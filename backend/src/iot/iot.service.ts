import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { SchedulesService } from '../schedules/schedules.service';
import { DOSE_CONFIRMATION_WINDOW_MINUTES } from '../common/dose-windows';
import {
  formatLocalHm,
  formatLocalYmd,
  getAppTimezone,
  getLocalDayRange,
  scheduledAtOnLocalDay,
} from '../common/app-timezone';
import { normalizeHm } from '../common/normalize-hm';
import { scheduleAppliesToDate } from '../schedules/schedule-applies';
import {
  randomClaimCode,
  randomPublicId,
  randomTokenHex,
  sha256Hex,
} from './iot-crypto';

const CLAIM_TTL_MS = 15 * 60 * 1000;

type DeviceMetricLevel = 'low' | 'normal' | 'high';
type DeviceMetricType = 'BP' | 'GLUCOSE';

const METRIC_PRESETS: Record<
  DeviceMetricType,
  Record<DeviceMetricLevel, { value?: number; unit?: string; systolic?: number; diastolic?: number }>
> = {
  GLUCOSE: {
    low: { value: 70, unit: 'mg/dL' },
    normal: { value: 100, unit: 'mg/dL' },
    high: { value: 180, unit: 'mg/dL' },
  },
  BP: {
    low: { systolic: 90, diastolic: 60, unit: 'mmHg' },
    normal: { systolic: 120, diastolic: 80, unit: 'mmHg' },
    high: { systolic: 160, diastolic: 100, unit: 'mmHg' },
  },
};

function hmToMinutes(hm: string): number {
  const [h, m] = hm.split(':').map((x) => Number(x));
  return h * 60 + m;
}

export type AuthenticatedDevice = {
  id: string;
  publicId: string;
  caretakerId: string;
  dependentUserId: string;
  name: string | null;
};

@Injectable()
export class IotService {
  constructor(
    private prisma: PrismaService,
    private users: UsersService,
    private schedules: SchedulesService,
  ) {}

  async prepareDevice(caretakerId: string, name?: string) {
    const caretaker = await this.prisma.user.findUnique({
      where: { id: caretakerId },
      select: { id: true, role: true },
    });
    if (!caretaker || caretaker.role !== Role.CARETAKER) {
      throw new ForbiddenException('Tylko opiekun może dodać urządzenie');
    }

    const publicId = await this.allocatePublicId();
    const claimToken = randomClaimCode(8);
    const claimTokenHash = sha256Hex(claimToken);
    const claimTokenExpiresAt = new Date(Date.now() + CLAIM_TTL_MS);
    const displayName = name?.trim() || `Urządzenie ${publicId}`;
    const email = `iot-${publicId.toLowerCase()}@device.bapka.local`;

    const result = await this.prisma.$transaction(async (tx) => {
      const dependent = await tx.user.create({
        data: {
          email,
          password: null,
          role: Role.DEPENDENT,
          roleSelected: true,
          name: displayName,
        },
        select: { id: true, name: true, email: true },
      });

      await tx.connection.create({
        data: {
          caretakerId,
          dependentId: dependent.id,
          isPaired: true,
          pin: null,
        },
      });

      const device = await tx.device.create({
        data: {
          publicId,
          name: displayName,
          caretakerId,
          dependentUserId: dependent.id,
          claimTokenHash,
          claimTokenExpiresAt,
          wifiConfigured: false,
        },
        select: {
          id: true,
          publicId: true,
          name: true,
          dependentUserId: true,
          claimTokenExpiresAt: true,
          createdAt: true,
        },
      });

      return { device, dependent };
    });

    return {
      deviceId: result.device.id,
      publicId: result.device.publicId,
      name: result.device.name,
      dependentUserId: result.device.dependentUserId,
      claimToken,
      claimExpiresAt: result.device.claimTokenExpiresAt,
      softApSsid: `bApka-${result.device.publicId}`,
    };
  }

  async claimDevice(claimToken: string, publicId?: string) {
    const token = claimToken?.trim().toUpperCase();
    if (!token) {
      throw new BadRequestException('Brak claimToken');
    }

    const claimTokenHash = sha256Hex(token);
    const device = await this.prisma.device.findFirst({
      where: {
        claimTokenHash,
        ...(publicId?.trim()
          ? { publicId: publicId.trim().toUpperCase() }
          : {}),
      },
    });

    if (!device) {
      throw new NotFoundException('Nieprawidłowy lub zużyty claim token');
    }
    if (device.secretHash) {
      throw new BadRequestException('Urządzenie już sparowane');
    }
    if (
      !device.claimTokenExpiresAt ||
      device.claimTokenExpiresAt.getTime() < Date.now()
    ) {
      throw new UnauthorizedException('Claim token wygasł — przygotuj ponownie');
    }

    const deviceSecret = randomTokenHex(32);
    const secretHash = sha256Hex(deviceSecret);
    const now = new Date();

    const updated = await this.prisma.device.update({
      where: { id: device.id },
      data: {
        secretHash,
        claimedAt: now,
        lastSeenAt: now,
        wifiConfigured: true,
        claimTokenHash: null,
        claimTokenExpiresAt: null,
      },
      select: {
        id: true,
        publicId: true,
        dependentUserId: true,
        name: true,
      },
    });

    return {
      deviceId: updated.id,
      publicId: updated.publicId,
      dependentUserId: updated.dependentUserId,
      name: updated.name,
      deviceSecret,
    };
  }

  async listDevices(caretakerId: string) {
    return this.prisma.device.findMany({
      where: { caretakerId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        publicId: true,
        name: true,
        dependentUserId: true,
        claimedAt: true,
        lastSeenAt: true,
        wifiConfigured: true,
        createdAt: true,
        dependent: {
          select: { id: true, name: true, email: true, lastMood: true },
        },
      },
    });
  }

  async deleteDevice(caretakerId: string, deviceId: string) {
    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      select: { id: true, caretakerId: true, dependentUserId: true },
    });
    if (!device || device.caretakerId !== caretakerId) {
      throw new NotFoundException('Urządzenie nie istnieje');
    }

    await this.users.deleteDependentAccount(
      caretakerId,
      device.dependentUserId,
    );
    return { ok: true };
  }

  async findDeviceBySecret(
    secret: string,
  ): Promise<AuthenticatedDevice | null> {
    const secretHash = sha256Hex(secret.trim());
    const device = await this.prisma.device.findUnique({
      where: { secretHash },
      select: {
        id: true,
        publicId: true,
        caretakerId: true,
        dependentUserId: true,
        name: true,
      },
    });
    return device;
  }

  async touchLastSeen(deviceId: string) {
    await this.prisma.device.update({
      where: { id: deviceId },
      data: { lastSeenAt: new Date() },
    });
  }

  async getDeviceState(device: AuthenticatedDevice) {
    await this.touchLastSeen(device.id);

    const now = new Date();
    const tz = getAppTimezone();
    const todayYmd = formatLocalYmd(now, tz);
    const { start, end } = getLocalDayRange(todayYmd, tz);
    const windowMs = DOSE_CONFIRMATION_WINDOW_MINUTES * 60 * 1000;

    await this.ensureTodayPendingLogs(device.dependentUserId, todayYmd, tz, start, end);

    const [logs, dependent] = await Promise.all([
      this.prisma.doseLog.findMany({
        where: {
          schedule: { userId: device.dependentUserId },
          scheduledAt: { gte: start, lt: end },
        },
        include: {
          schedule: {
            select: {
              id: true,
              medication: true,
              dosage: true,
              time: true,
              inventory: { select: { name: true, type: true } },
            },
          },
        },
        orderBy: { scheduledAt: 'asc' },
      }),
      this.prisma.user.findUnique({
        where: { id: device.dependentUserId },
        select: {
          id: true,
          name: true,
          lastMood: true,
          lastMoodAt: true,
          moodEnabled: true,
          moodCheckTimes: true,
        },
      }),
    ]);

    const doses = logs.map((log) => {
      const scheduledMs = log.scheduledAt.getTime();
      const inWindow =
        now.getTime() >= scheduledMs - windowMs &&
        now.getTime() <= scheduledMs + windowMs;
      const pending = log.status === 'PENDING';
      const shouldAlarm = pending && inWindow;
      const activityType =
        log.schedule.inventory?.type?.trim()?.toUpperCase() || 'MEDICATION';
      return {
        logId: log.id,
        scheduleId: log.schedule.id,
        activityType,
        medication:
          log.schedule.inventory?.name?.trim() ||
          log.schedule.medication?.trim() ||
          'lek',
        dosage: log.schedule.dosage,
        time: log.schedule.time,
        status: log.status,
        scheduledAt: log.scheduledAt.toISOString(),
        shouldAlarm,
      };
    });

    const weekday = this.localWeekdayIndex(now, tz); // 0=Pn … 6=Nd
    const moodPrompt = await this.resolveMoodPrompt(
      device.dependentUserId,
      dependent?.moodEnabled === true,
      dependent?.moodCheckTimes ?? [],
      now,
      tz,
      windowMs,
    );
    const doseAlarm = doses.some((d) => d.shouldAlarm);

    return {
      serverTime: now.toISOString(),
      timeZone: tz,
      weekday,
      device: {
        id: device.id,
        publicId: device.publicId,
        name: device.name,
      },
      dependent: dependent
        ? {
            id: dependent.id,
            name: dependent.name,
            lastMood: dependent.lastMood,
            lastMoodAt: dependent.lastMoodAt,
            moodEnabled: dependent.moodEnabled,
          }
        : null,
      shouldAlarm: doseAlarm || moodPrompt.active,
      moodPrompt,
      doses,
    };
  }

  private async resolveMoodPrompt(
    userId: string,
    moodEnabled: boolean,
    moodCheckTimes: string[],
    now: Date,
    tz: string,
    windowMs: number,
  ): Promise<{ active: boolean; slotTime: string | null }> {
    if (!moodEnabled) {
      return { active: false, slotTime: null };
    }

    const nowHm = formatLocalHm(now, tz);
    const nowMin = hmToMinutes(nowHm);
    const windowMin = Math.max(1, Math.round(windowMs / 60_000));

    let activeSlot: string | null = null;
    for (const raw of moodCheckTimes) {
      const slot = normalizeHm(String(raw));
      if (!slot) continue;
      const slotMin = hmToMinutes(slot);
      const delta = Math.abs(nowMin - slotMin);
      const wrapDelta = Math.min(delta, 24 * 60 - delta);
      if (wrapDelta <= windowMin) {
        activeSlot = slot;
        break;
      }
    }

    if (!activeSlot) {
      return { active: false, slotTime: null };
    }

    const recentSince = new Date(now.getTime() - windowMs);
    const recentMood = await this.prisma.moodLog.findFirst({
      where: {
        userId,
        createdAt: { gte: recentSince },
      },
      select: { id: true },
    });

    if (recentMood) {
      return { active: false, slotTime: activeSlot };
    }

    return { active: true, slotTime: activeSlot };
  }

  async markDoseFromDevice(
    device: AuthenticatedDevice,
    scheduleId: string,
    status: 'TAKEN' | 'MISSED',
    clientEventId?: string,
  ) {
    return this.withIdempotency(device.id, clientEventId, 'MARK', async () => {
      await this.touchLastSeen(device.id);
      const log = await this.schedules.markDose(
        device.dependentUserId,
        scheduleId,
        status,
        'DEVICE_ESP32',
      );
      return { duplicate: false as const, log };
    });
  }

  async moodFromDevice(
    device: AuthenticatedDevice,
    mood: string,
    clientEventId?: string,
  ) {
    return this.withIdempotency(device.id, clientEventId, 'MOOD', async () => {
      await this.touchLastSeen(device.id);
      const result = await this.users.updateMood(
        device.dependentUserId,
        mood,
        'DEVICE_ESP32',
      );
      return { duplicate: false as const, mood: result };
    });
  }

  async metricFromDevice(
    device: AuthenticatedDevice,
    type: DeviceMetricType,
    level: DeviceMetricLevel,
    scheduleId?: string,
    clientEventId?: string,
  ) {
    return this.withIdempotency(device.id, clientEventId, 'METRIC', async () => {
      await this.touchLastSeen(device.id);
      const preset = METRIC_PRESETS[type]?.[level];
      if (!preset) {
        throw new BadRequestException('Nieprawidłowy typ lub poziom metryki');
      }

      const log = await this.prisma.healthMetricLog.create({
        data: {
          userId: device.dependentUserId,
          type,
          measuredAt: new Date(),
          value: preset.value ?? null,
          unit: preset.unit ?? null,
          systolic: preset.systolic ?? null,
          diastolic: preset.diastolic ?? null,
          pulse: null,
          source: 'DEVICE_ESP32',
        },
      });

      let dose = null;
      const sid = scheduleId?.trim();
      if (sid) {
        dose = await this.schedules.markDose(
          device.dependentUserId,
          sid,
          'TAKEN',
          'DEVICE_ESP32',
        );
      }

      return {
        duplicate: false as const,
        metric: log,
        level,
        dose,
      };
    });
  }

  async sosFromDevice(
    device: AuthenticatedDevice,
    note?: string,
    clientEventId?: string,
  ) {
    return this.withIdempotency(device.id, clientEventId, 'SOS', async () => {
      await this.touchLastSeen(device.id);
      const log = await this.users.createSosLog(
        device.dependentUserId,
        note,
        'DEVICE_ESP32',
      );
      return { duplicate: false as const, log };
    });
  }

  private async withIdempotency<T>(
    deviceId: string,
    clientEventId: string | undefined,
    kind: string,
    fn: () => Promise<T>,
  ): Promise<T | { duplicate: true; kind: string; clientEventId: string }> {
    const id = clientEventId?.trim();
    if (!id) {
      return fn();
    }

    try {
      await this.prisma.deviceEvent.create({
        data: { deviceId, clientEventId: id, kind },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        return { duplicate: true, kind, clientEventId: id };
      }
      throw err;
    }

    return fn();
  }

  private async ensureTodayPendingLogs(
    dependentUserId: string,
    todayYmd: string,
    tz: string,
    dayStart: Date,
    dayEnd: Date,
  ) {
    const schedules = await this.prisma.schedule.findMany({
      where: { userId: dependentUserId },
      select: {
        id: true,
        time: true,
        type: true,
        startDate: true,
        endDate: true,
        daysOfWeek: true,
      },
    });

    for (const schedule of schedules) {
      if (!scheduleAppliesToDate(schedule, todayYmd, tz)) continue;
      if (!schedule.time || !/^\d{2}:\d{2}$/.test(schedule.time)) continue;

      const existing = await this.prisma.doseLog.findFirst({
        where: {
          scheduleId: schedule.id,
          scheduledAt: { gte: dayStart, lt: dayEnd },
        },
        select: { id: true },
      });
      if (existing) continue;

      const planned = scheduledAtOnLocalDay(schedule.time, todayYmd, tz);
      await this.prisma.doseLog.create({
        data: {
          scheduleId: schedule.id,
          status: 'PENDING',
          scheduledAt: planned,
        },
      });
    }
  }

  private async allocatePublicId(): Promise<string> {
    for (let attempt = 0; attempt < 12; attempt++) {
      const publicId = randomPublicId(4);
      const existing = await this.prisma.device.findUnique({
        where: { publicId },
        select: { id: true },
      });
      if (!existing) return publicId;
    }
    throw new BadRequestException('Nie udało się wygenerować publicId');
  }

  /** 0 = poniedziałek … 6 = niedziela (Europe/Warsaw). */
  private localWeekdayIndex(now: Date, timeZone: string): number {
    const fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
    });
    const short = fmt.format(now);
    const map: Record<string, number> = {
      Mon: 0,
      Tue: 1,
      Wed: 2,
      Thu: 3,
      Fri: 4,
      Sat: 5,
      Sun: 6,
    };
    return map[short] ?? 0;
  }
}

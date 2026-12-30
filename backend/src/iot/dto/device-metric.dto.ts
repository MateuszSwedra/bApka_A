import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class DeviceMetricDto {
  @ApiProperty({ enum: ['BP', 'GLUCOSE'] })
  @IsIn(['BP', 'GLUCOSE'])
  type!: 'BP' | 'GLUCOSE';

  @ApiProperty({
    enum: ['low', 'normal', 'high'],
    description: 'Ocena jakościowa z 3 przycisków ESP32',
  })
  @IsIn(['low', 'normal', 'high'])
  level!: 'low' | 'normal' | 'high';

  @ApiPropertyOptional({
    description: 'Opcjonalnie oznacz powiązaną dawkę jako TAKEN',
  })
  @IsOptional()
  @IsString()
  scheduleId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  clientEventId?: string;
}

import serial
import sys
import time

PORT = sys.argv[1] if len(sys.argv) > 1 else "COM7"
BAUD = int(sys.argv[2]) if len(sys.argv) > 2 else 115200

ser = serial.Serial(PORT, BAUD, timeout=0.5)
print(f"Connected to {PORT} @ {BAUD}", flush=True)
print("--- monitor running (reset board to see boot log) ---", flush=True)
try:
    while True:
        data = ser.read(ser.in_waiting or 1)
        if data:
            sys.stdout.write(data.decode("utf-8", errors="replace"))
            sys.stdout.flush()
        else:
            time.sleep(0.05)
except KeyboardInterrupt:
    pass
finally:
    ser.close()

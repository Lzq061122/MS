"""Run a game diagnostic on an inactive Windows desktop using scene-local input."""
import argparse
import os
from pathlib import Path
import time

from isolated_flight_process import IsolatedProcess


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cwd", type=Path, required=True)
    parser.add_argument("--timeout", type=int, default=150)
    parser.add_argument("command", nargs=argparse.REMAINDER)
    args = parser.parse_args()
    command = args.command[1:] if args.command[:1] == ["--"] else args.command
    if not command:
        parser.error("Provide a game executable and arguments after --")
    env = os.environ.copy()
    env["REGZ_ISOLATED_TEST"] = "1"
    process = IsolatedProcess(command, args.cwd, env)
    try:
        deadline = time.monotonic() + args.timeout
        while process.poll() is None:
            process.check_windows()
            if time.monotonic() >= deadline:
                raise TimeoutError("Background diagnostic exceeded its time limit")
            time.sleep(.12)
        return process.poll()
    finally:
        if process.poll() is None:
            process.kill()
        process.close()


if __name__ == "__main__":
    raise SystemExit(main())

"""Verify native desktop isolation with a disabled diagnostic window before launching Godot."""
from ctypes import wintypes as w
import ctypes
import json
import os
from pathlib import Path
import sys
import time

from isolated_flight_process import IsolatedProcess, input_name, kernel, name, user

if len(sys.argv)>1 and sys.argv[1]=="--child":
    user.GetThreadDesktop.argtypes=[w.DWORD]
    user.GetThreadDesktop.restype=w.HANDLE
    current=name(user.GetThreadDesktop(kernel.GetCurrentThreadId()))
    if not current.startswith("RegzBench-") or current==input_name():
        raise SystemExit(2)
    user.CreateWindowExW.restype=w.HWND
    window=user.CreateWindowExW(0,"STATIC","Regz test",0x88000000,0,0,240,140,0,0,0,0)
    if not window:raise ctypes.WinError(ctypes.get_last_error())
    user.ShowWindow(window,4)
    time.sleep(.7)
else:
    p=IsolatedProcess([sys.executable,str(Path(__file__).resolve()),"--child"],Path.cwd(),os.environ)
    states=[]
    while p.poll() is None:
        states.append(p.check_windows())
        time.sleep(.05)
    result={"untouched_input_desktop":all(x[0] for x in states),
            "separate_desktop_window_seen":any(x[1] for x in states),"exit":p.poll(),"samples":len(states)}
    p.close()
    dest=Path(sys.argv[1])
    dest.parent.mkdir(exist_ok=True,parents=True)
    dest.write_text(json.dumps(result),encoding="utf8")
    print(result)
    raise SystemExit(0 if result["untouched_input_desktop"] and result["separate_desktop_window_seen"] and result["exit"]==0 else 2)

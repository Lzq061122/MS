"""Launch a benchmark on a separate Windows desktop without ever making it the input desktop."""
import ctypes
from ctypes import wintypes as w
import os
from pathlib import Path
import subprocess
import uuid

import psutil

user = ctypes.WinDLL("user32",use_last_error=True)
kernel = ctypes.WinDLL("kernel32",use_last_error=True)
user.CreateDesktopW.argtypes=[w.LPCWSTR,w.LPCWSTR,w.LPVOID,w.DWORD,w.DWORD,w.LPVOID]
user.CreateDesktopW.restype=w.HANDLE
user.OpenInputDesktop.argtypes=[w.DWORD,w.BOOL,w.DWORD]
user.OpenInputDesktop.restype=w.HANDLE
user.GetUserObjectInformationW.argtypes=[w.HANDLE,ctypes.c_int,w.LPVOID,w.DWORD,ctypes.POINTER(w.DWORD)]
user.CloseDesktop.argtypes=[w.HANDLE]
user.GetWindowThreadProcessId.argtypes=[w.HWND,ctypes.POINTER(w.DWORD)]
user.GetClientRect.argtypes=[w.HWND,ctypes.POINTER(w.RECT)]
user.IsWindowVisible.argtypes=[w.HWND]
enum_proc=ctypes.WINFUNCTYPE(w.BOOL,w.HWND,w.LPARAM)
user.EnumDesktopWindows.argtypes=[w.HANDLE,enum_proc,w.LPARAM]

class Startup(ctypes.Structure):
    _fields_=[('cb',w.DWORD),('lpReserved',w.LPWSTR),('lpDesktop',w.LPWSTR),('lpTitle',w.LPWSTR),
              ('dwX',w.DWORD),('dwY',w.DWORD),('dwXSize',w.DWORD),('dwYSize',w.DWORD),
              ('dwXCountChars',w.DWORD),('dwYCountChars',w.DWORD),('dwFillAttribute',w.DWORD),
              ('dwFlags',w.DWORD),('wShowWindow',w.WORD),('cbReserved2',w.WORD),('lpReserved2',w.LPVOID),
              ('hStdInput',w.HANDLE),('hStdOutput',w.HANDLE),('hStdError',w.HANDLE)]

class Child(ctypes.Structure):
    _fields_=[('process',w.HANDLE),('thread',w.HANDLE),('pid',w.DWORD),('tid',w.DWORD)]

kernel.CreateProcessW.argtypes=[w.LPCWSTR,w.LPWSTR,w.LPVOID,w.LPVOID,w.BOOL,w.DWORD,w.LPVOID,w.LPCWSTR,
                                ctypes.POINTER(Startup),ctypes.POINTER(Child)]
kernel.CloseHandle.argtypes=[w.HANDLE]
kernel.GetExitCodeProcess.argtypes=[w.HANDLE,ctypes.POINTER(w.DWORD)]

def name(handle):
    buf=ctypes.create_unicode_buffer(128)
    size=w.DWORD()
    if not user.GetUserObjectInformationW(handle,2,buf,ctypes.sizeof(buf),ctypes.byref(size)):
        raise ctypes.WinError(ctypes.get_last_error())
    return buf.value

def input_name():
    handle=user.OpenInputDesktop(0,False,1)
    if not handle:raise ctypes.WinError(ctypes.get_last_error())
    try:return name(handle)
    finally:user.CloseDesktop(handle)

def windows(handle,pid):
    found=[]
    def count(hwnd,_):
        owner=w.DWORD()
        user.GetWindowThreadProcessId(hwnd,ctypes.byref(owner))
        if owner.value==pid and user.IsWindowVisible(hwnd):
            rect=w.RECT()
            user.GetClientRect(hwnd,ctypes.byref(rect))
            found.append([rect.right,rect.bottom])
        return True
    user.EnumDesktopWindows(handle,enum_proc(count),0)
    return found

class IsolatedProcess:
    def __init__(self,args,cwd,env):
        self.original=input_name()
        self.desktop="RegzBench-"+uuid.uuid4().hex
        self.handle=user.CreateDesktopW(self.desktop,None,None,0,0x10000000,None)
        if not self.handle:raise ctypes.WinError(ctypes.get_last_error())
        try:
            if name(self.handle)!=self.desktop or self.desktop==input_name():
                raise RuntimeError("Desktop is not isolated")
            si=Startup()
            si.cb=ctypes.sizeof(si)
            si.lpDesktop="winsta0\\"+self.desktop
            si.dwFlags=1
            si.wShowWindow=4
            child=Child()
            command=ctypes.create_unicode_buffer(subprocess.list2cmdline([str(s) for s in args]))
            block=ctypes.create_unicode_buffer("\0".join(k+"="+str(v) for k,v in sorted(env.items()))+"\0\0")
            if not kernel.CreateProcessW(str(args[0]),command,None,None,False,0x08000400,ctypes.cast(block,w.LPVOID),
                      str(cwd),ctypes.byref(si),ctypes.byref(child)):raise ctypes.WinError(ctypes.get_last_error())
            self.pid=child.pid
            self.child=child.process
            kernel.CloseHandle(child.thread)
        except Exception:
            user.CloseDesktop(self.handle)
            raise
    def check_windows(self):
        current=input_name()
        if current==self.desktop:
            self.kill()
            raise RuntimeError("Bench desktop became active")
        return [current==self.original,windows(self.handle,self.pid)]
    def poll(self):
        status=w.DWORD()
        if not kernel.GetExitCodeProcess(self.child,ctypes.byref(status)):raise ctypes.WinError(ctypes.get_last_error())
        return None if status.value==259 else status.value
    def kill(self):
        p=psutil.Process(self.pid)
        for c in p.children(recursive=True):c.kill()
        p.kill()
    def close(self):
        kernel.CloseHandle(self.child)
        user.CloseDesktop(self.handle)

'  ============================================================
'  IpDetectTask.brs - Background Task for opt-in IP region
'  detection (ipwho.is). Keeps roUrlTransfer off the UI thread.
'  ============================================================

sub init()
    m.top.functionName = "run"
end sub

sub run()
    m.top.result = detectRegionByIp()
end sub

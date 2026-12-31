sub init()
    m.top.functionName = "execute"
end sub

sub execute()
    url = trimStr(toStr(m.top.profileUrl))
    if url = "" or not isValidProfileHttpsUrl(url) then
        m.top.profileData = {}
        m.top.status = "empty"
        return
    end if

    xfer = CreateObject("roUrlTransfer")
    xfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    xfer.InitClientCertificates()
    xfer.SetUrl(url)
    xfer.AddHeader("User-Agent", "FreeYourTV/1.0.6 Roku")
    xfer.AddHeader("Accept", "application/json")
    raw = xfer.GetToString()
    if raw = invalid or raw = "" or Len(raw) > 262144 then
        m.top.profileData = {}
        m.top.status = "error"
        return
    end if

    parsed = ParseJson(raw)
    if parsed = invalid or Type(parsed) <> "roAssociativeArray" then
        m.top.profileData = {}
        m.top.status = "error"
        return
    end if

    m.top.profileData = parsed
    m.top.status = "ok"
end sub

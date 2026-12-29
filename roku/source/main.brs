'  ============================================================
'  main.brs - Application entry point.
'  Creates the SceneGraph screen, handles launch & runtime deep
'  linking (roInputEvent / certification req 5.1 & 5.2), observes
'  exitApp (req 4.6), and runs the message loop.
'  ============================================================

sub Main(args as dynamic)
    screen = CreateObject("roSGScreen")
    m.port = CreateObject("roMessagePort")
    screen.SetMessagePort(m.port)

    scene = screen.CreateScene("MainScene")
    screen.show()

    ' Listen for runtime deep links (roInputEvent) while the app is open.
    input = CreateObject("roInput")
    input.SetMessagePort(m.port)

    ' Observe the exitApp field so the scene can request termination.
    scene.observeField("exitApp", m.port)

    ' Forward launch deep link params (if provided).
    if args <> invalid and Type(args) = "roAssociativeArray" then
        cid = ""
        mtype = ""
        if args.contentId <> invalid then
            cid = args.contentId
        else if args.contentid <> invalid then
            cid = args.contentid
        end if
        if args.mediaType <> invalid then
            mtype = args.mediaType
        else if args.mediatype <> invalid then
            mtype = args.mediatype
        end if
        if cid <> "" then
            scene.deepLink = { contentId: cid, mediaType: mtype }
        end if
    end if

    while true
        msg = wait(0, m.port)
        msgType = type(msg)
        if msgType = "roSGScreenEvent" then
            if msg.isScreenClosed() then
                exit while
            end if
        else if msgType = "roSGNodeEvent" then
            if msg.getField() = "exitApp" then
                exit while
            end if
        else if msgType = "roInputEvent" then
            info = msg.GetInfo()
            if info <> invalid and Type(info) = "roAssociativeArray" then
                cid = ""
                mtype = ""
                if info.contentId <> invalid then
                    cid = info.contentId
                else if info.contentid <> invalid then
                    cid = info.contentid
                end if
                if info.mediaType <> invalid then
                    mtype = info.mediaType
                else if info.mediatype <> invalid then
                    mtype = info.mediatype
                end if
                if cid <> "" then
                    scene.deepLink = { contentId: cid, mediaType: mtype }
                end if
            end if
        end if
    end while
end sub

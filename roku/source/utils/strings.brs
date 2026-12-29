'  ============================================================
'  strings.brs - BrightScript string helpers.
'  BrightScript standard lacks Replace / continue / break, so this
'  module provides a replaceAll() helper used across the port.
'  ============================================================

' Safe string coercion helper: BrightScript's Str() only accepts numbers
' and throws Type Mismatch when called on a String.
function toStr(value as dynamic) as string
    if value = invalid then
        return ""
    end if
    tName = Type(value)
    if tName = "roString" or tName = "String" then
        return value
    else if tName = "roInt" or tName = "Integer" or tName = "roInteger" or tName = "roLongInteger" or tName = "LongInteger" or tName = "roFloat" or tName = "Float" or tName = "roDouble" or tName = "Double" then
        return Str(value).Trim()
    else if tName = "roBoolean" or tName = "Boolean" then
        if value then
            return "true"
        else
            return "false"
        end if
    end if
    return ""
end function

' Safe trim helper: BrightScript's Trim() is a method on roString, not a global function.
function trimStr(value as dynamic) as string
    return toStr(value).Trim()
end function

' Replace all occurrences of `find` with `repl` in `s`.
function replaceAll(s as string, find as string, repl as string) as string
    if s = invalid then
        return ""
    end if
    if find = "" then
        return s
    end if
    result = ""
    cursor = 1
    lenS = Len(s)
    done = false
    while not done
        if cursor > lenS then
            done = true
        else
            idx = InStr(cursor, s, find)
            if idx = 0 then
                result = result + Mid(s, cursor)
                done = true
            else
                result = result + Mid(s, cursor, idx - cursor) + repl
                cursor = idx + Len(find)
            end if
        end if
    end while
    return result
end function

' Parse a "RRGGBB" hex string (with or without leading #) to an integer.
function hexToInt(hexStr as string) as integer
    if hexStr = invalid then
        return 0
    end if
    h = hexStr
    if Left(h, 1) = "#" then
        h = Mid(h, 2)
    end if
    ' Strip any "0x" prefix.
    if Left(h, 2) = "0x" or Left(h, 2) = "0X" then
        h = Mid(h, 3)
    end if
    num = 0
    for i = 1 to Len(h)
        c = Mid(h, i, 1)
        d = 0
        if c >= "0" and c <= "9" then
            d = Val(c)
        else if c >= "A" and c <= "F" then
            d = 10 + (Asc(c) - 65)
        else if c >= "a" and c <= "f" then
            d = 10 + (Asc(c) - 97)
        end if
        num = num * 16 + d
    end for
    return num
end function

' Convert "#RRGGBB" to Roku "0xRRGGBBFF".
function hexColor(cssHex as string) as string
    if cssHex = invalid or cssHex = "" then
        return "0x111113FF"
    end if
    h = cssHex
    if Left(h, 1) = "#" then
        h = Mid(h, 2)
    end if
    if Len(h) < 6 then
        h = Right("000000" + h, 6)
    end if
    num = hexToInt(h)
    s = StrI(num, 16)
    while Len(s) < 8
        s = "0" + s
    end while
    return "0x" + UCase(s)
end function

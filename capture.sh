#!/bin/bash
S="C:/Users/vicky/AppData/Local/Temp/claude/fs/shots"
mkdir -p "$S"
BASE="http://localhost:8100"
shot(){ agent-browser open "$BASE$1" >/dev/null 2>&1; sleep "${3:-11}"; agent-browser screenshot "$S/$2.png" 2>&1 | tail -1; }
role(){ agent-browser eval "localStorage.setItem('demoRole','$1');'ok'" >/dev/null 2>&1; }

agent-browser viewport 390 844 2>&1 | tail -1

# entry
shot "/" "00-role-picker" 8

# patient
role patient
shot "/(patient)" "p1-home"
shot "/(patient)/triage" "p2-triage-chat"
shot "/(patient)/voice" "p3-voice"
shot "/(patient)/cough" "p4-cough"
shot "/(patient)/doctors" "p5-doctors"
shot "/(patient)/doctor/1" "p6-doctor-detail"
shot "/(patient)/appointments" "p7-appointments"
shot "/(patient)/reports" "p8-reports"
shot "/(patient)/reports-uploaded" "p9-reports-uploaded"
shot "/(patient)/search" "p10-search"
shot "/(patient)/triage-pain" "p11-triage-pain"

# doctor
role doctor
shot "/(doctor)" "d1-today"
shot "/(doctor)/appointment/1" "d2-appointment"
shot "/(doctor)/xray" "d3-xray"
shot "/(doctor)/prescribe" "d4-prescribe"
shot "/(doctor)/patients" "d5-patients"

# pharmacy
role pharmacy
shot "/(pharmacy)" "ph1-queue"
shot "/(pharmacy)/inventory" "ph2-inventory"

# admin
role admin
shot "/(admin)" "a1-dashboard"
shot "/(admin)/users" "a2-users"
shot "/(admin)/triage-log" "a3-triage-log"
shot "/(admin)/models" "a4-models"

# shared
role patient
shot "/settings" "s1-settings"
shot "/call/1" "s2-call"

echo "CAPTURE_DONE"
ls "$S" | wc -l

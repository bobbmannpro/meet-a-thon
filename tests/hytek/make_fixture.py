# Build a small made-up .hy3 from real line layouts: names, IDs, birthdays,
# team and meet are all fictional. Keeps the column layout Meet Manager uses.
import sys, re
src = open(sys.argv[1], encoding="latin1").read().splitlines()
def put(l, start, text):  # start is 0-based
    l = l.ljust(start + len(text)); return l[:start] + text + l[start + len(text):]
def first(pred):
    return next(i for i, l in enumerate(src) if pred(l))
A1 = put(src[0][:58], 58, "Fictional Test License".ljust(53))
B1 = put(src[1], 2, "2027 Fictional Test Meet".ljust(45)); B1 = put(B1, 47, "Test Pool".ljust(45))
C1 = put("C1FTST Fictional Test Team".ljust(80), 0, "C1FTST Fictional Test Team")
people = [(" 901", "Testa", "Ann", "F"), (" 902", "Sample", "Beth", "F"), (" 903", "Mockley", "Cara", "F"), (" 904", "Fakerson", "Dana", "F")]
d1src = src[first(lambda l: l.startswith("D1"))]
D1 = []
for pid, last, fn, g in people:
    l = put(d1src, 2, g); l = put(l, 3, pid.rjust(5)); l = put(l, 8, last.ljust(20)); l = put(l, 28, fn.ljust(20)); l = put(l, 48, "".ljust(20))
    l = put(l, 68, " ".ljust(15)); l = put(l, 88, "01012015"); D1.append(l)
def e_pair(code, rtype):
    for i, l in enumerate(src):
        if l.startswith("E1") and i + 1 < len(src) and src[i+1].startswith("E2") and src[i+1][2] == rtype and src[i+1][12] == code and (code in "RS" or float(src[i+1][3:11] or 0) > 0):
            return l, src[i+1]
def fix_e1(l, pid, last): return put(put(l, 3, pid.rjust(5)), 8, last[:5].ljust(5))
body = [A1, B1, C1]
plan = [(0, " ", "F"), (0, " ", "P"), (1, "Q", "F"), (2, "R", "F"), (3, "S", "P")]
for k, (pid, last, fn, g) in enumerate(people):
    body.append(D1[k])
    for who, code, rt in plan:
        if who != k: continue
        e1, e2 = e_pair(code, rt)
        if who == 0 and rt == "P": e1 = put(e1, 14, ann_final[14:42])   # Ann's prelim is the same event as her final
        e1 = fix_e1(e1, pid, last); body += [e1, e2]
        if who == 0 and rt == "F": ann_final = e1
# one relay with splits between F2 and F3, legs are the four swimmers
i = first(lambda l: l.startswith("F1") and src[src.index(l)+2].startswith("G1"))
f1, f2, g1, f3 = src[i], src[i+1], src[i+2], src[i+3]
f1 = put(f1, 2, "FTST ")
legs = "".join(f"{g}{pid.rjust(5)}{last[:5].ljust(5)}F{n+1}" for n, (pid, last, fn, g) in enumerate(people))
body += [f1, f2, g1, ("F3" + legs).ljust(len(f3))]
open(sys.argv[2], "w", encoding="latin1", newline="").write("\r\n".join(body) + "\r\n")

import sys
src = open(sys.argv[1], encoding="latin1").read().splitlines()
def put(l, s, t): l = l.ljust(s + len(t)); return l[:s] + t + l[s+len(t):]
A0 = next(l for l in src if l.startswith("A0")); B1 = next(l for l in src if l.startswith("B1")); Z0 = [l for l in src if l.startswith("Z0")]
B1 = put(B1, 11, "Fictional Test Meet".ljust(30)); B1 = put(B1, 41, "Test Pool".ljust(22))
C1 = next(l for l in src if l.startswith("C1")); C1 = put(C1, 11, "  FTST"); C1 = put(C1, 17, "Fictional Test Team".ljust(30))
d0 = [l for l in src if l.startswith("D0")]
fin = lambda l: l[115:123].strip(); pre = lambda l: l[97:105].strip()
pick = [next(l for l in d0 if fin(l)[:1].isdigit()), next(l for l in d0 if not fin(l) and pre(l)[:1].isdigit()), next(l for l in d0 if "DQ" in fin(l))]
names = ["Testa, Ann", "Sample, Beth", "Mockley, Cara"]
out = [A0, B1, C1]
for l, n in zip(pick, names):
    l = put(l, 11, n.ljust(28)); l = put(l, 39, "".ljust(12)); l = put(l, 55, "01012015"); out.append(l)
out += Z0
open(sys.argv[2], "w", encoding="latin1", newline="").write("\r\n".join(out) + "\r\n")

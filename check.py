#!/usr/bin/env python3
"""Спира публикуването, ако изтеглената програма е непълна."""
import json, sys, time
main = "bnt1 btv nova btvstory diemafamily axn star natgeo discovery".split()
now = time.time() / 60
chans = {c["id"]: c["programmes"] for c in json.load(open(sys.argv[1], encoding="utf-8"))["channels"]}
full = sum(bool(p) for p in chans.values())
bad = [c for c in main if not any(p[1] > now and p[0] < now + 720 for p in chans.get(c, []))]
print(f"{full} канала с програма; основни без програма: {bad or 'няма'}")
sys.exit(1 if full < 60 or bad else 0)

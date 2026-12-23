---
title: Spec-Guard
colorFrom: indigo
colorTo: green
sdk: static
app_file: index.html
pinned: false
short_description: Visual programs you can check, block by block
---

# Spec-Guard: public showcase

M.Tech CSE (Information Security and Privacy), SVNIT Surat. Guide: Prof. Mukesh A. Zaveri.

This site is the Spec-Guard demo interface without a server or a GPU. Every page reads the archived
runs of the dissertation, exported by `deploy/export_static.py`. "How it works" runs the two architecture
figures of the dissertation block by block on real test pictures: model outputs are replayed from the archived runs, and
the rules between them are computed in the browser and checked against every archived row. The same figures can show the
whole test set, with the number of questions on every arrow. One question can also be put side by side for every system. The page also holds three narrated videos with Hindi
subtitles, a reference of every block and a glossary. The site guide lists every page, what can be tested and what should happen. On the live demo page visitors can draw the box themselves and compare
it with the systems, move objects in a playground and see the rows, the count, the program and the answer follow, or count in a picture of their own with a small detector that runs in the browser (YOLOX-s, Apache 2.0; not the
reported system, and the picture is not sent anywhere). The findings set the two systems beside ViperGPT, PropTest and VIRO, and sort every wrong answer by what went wrong. The test set explorer covers OpenRef, RefCOCO, RefCOCO+ and RefCOCOg with every
archived program and property test; Results, Findings and Models show every reported number with its source. The live demo, which runs
the code models and SAM 3 on a new image, needs about 54 GB of GPU memory and is shown only from the
SVNIT cluster.

Data: OpenRef test images (arXiv 2605.25706); COCO train2014 images (Lin et al., 2014), shown as
reduced copies under their original Flickr licences, for the RefCOCO family. Research prototype for
referring-expression grounding; not for identifying or tracking people.

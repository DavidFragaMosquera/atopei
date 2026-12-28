<div align="center">

<img src="public/icono.svg" width="84" alt="">

# Atopei!

**Stop hunting for sheet metal. See where it is.**

An interactive floor plan to find, move and count stock in a laser cutting workshop.

**[Try the live demo](https://atopei.vercel.app/)** (in Spanish), no sign-up, nothing to install.

[Español](README.md) · [Architecture (Spanish)](docs/ARQUITECTURA.md) · [Roadmap (Spanish)](docs/HOJA-DE-RUTA.md)

![Finding a sheet pack, moving it and counting a stack from a photo](docs/demo.gif)

</div>

*Atopei* (ah-toh-PAY) is Galician for "I found it", which is what you say when the sheet turns up on the first try. The interface is in Spanish.

## Why

Management software usually tells you **how much** material you have. On the shop floor, what people need is **which slot it is in**, and a way to log a move in seconds, with gloves on.

## What it does

- **Draw your own workshop** from scratch, by hand or by answering a few questions.
- **Search the way people ask for it:** `s275 5`, `3000x1500`, a batch or heat number, or `A-5-03`. The plan lights up the matches.
- **Count a stack from a photo.** Mark the first and last sheet. Every sheet is highlighted so a person can check it. The image never leaves the device.
- **Close a machine job:** sheets used, full sheets returned, and the offcut worth keeping.
- **Reuse offcuts:** type the part size and get the ones that fit, tightest first.
- **Full history** for every pack, on desktop, tablet and phone.

## Run it

```bash
git clone https://github.com/DavidFragaMosquera/atopei.git
cd atopei
npm install
npm run dev
```

Requires Node.js 22.12 or later. Choose **Explorar la demo** for a fictional workshop full of stock. No account or database needed.

## How it is built

React, TypeScript and Vite, with no UI, charting or vision libraries. The plan is hand-written SVG, and the counter is a purpose-built algorithm that looks for the rhythm of the joints between sheets. Stock rules are pure functions, kept apart from the interface and covered by 50 tests, including a real photo of 32 sheets.

## Current limits

This is a working prototype, not a production system. Data lives in a single browser, there are no user accounts yet, and photo counting is an aid that has been tried on only a few real pictures.

## Author

**David Fraga Mosquera**, interested in digitalising industrial processes from the shop floor up. [github.com/DavidFragaMosquera](https://github.com/DavidFragaMosquera)

## License

© 2026 David Fraga Mosquera. **All rights reserved.** The source is published for review and demo only. Using it in a company, copying or changing it requires written permission. See [LICENSE](LICENSE) and the [third-party notices](public/terceros.txt).

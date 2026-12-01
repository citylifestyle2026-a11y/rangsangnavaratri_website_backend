# Backend patch - Face Scan (Navratri backend)

QR Scan mate backend ma kai badalvanu nathi. **Face Scan** mate aa files tamara backend
ma same path par replace karo:

| File | Shu umeryu |
|---|---|
| `models/bookingTicket.model.js` | `attendee.faceDescriptor` ane `attendee.faceSourceImage` (bane `select: false`, kyarey client ne nathi jata) |
| `services/qr.service.js` | `faceMatch`, `faceCheckIn` (+ pehlano atomic check-in fix) |
| `controllers/qr.controller.js` | 2 navi handlers |
| `validators/qr.validation.js` | 2 navi validations |
| `routes/qr.routes.js` | `POST /api/qr/face-match`, `POST /api/qr/face-check-in` (QR jevi j permission: admin / checker "QR Pass") |
| `scripts/buildFaceData.js` | photo -> fingerprint banavvani script |

Navi npm package live server par NATHI joiti.

## Fingerprint banavo (tamara computer par)

Backend folder ma (`.env` ma `MONGO_URI` ane `PUBLIC_API_URL` hovu joiye):

```bash
npm i --no-save @vladmandic/face-api @tensorflow/tfjs-node
node scripts/buildFaceData.js
```

- Fakt navi / badlayeli photo vala tickets process thay. Badha fari mate `--all`.
- Photo badlay to junu fingerprint automatic ignore thay (faceSourceImage != profileImage)
  jya sudhi script fari na chalo.
- Navi registrations aave tyare script fari chalavo (jem ke event na dar divase savare).
- Photo ma face na male tene script yaad kare, ane list print kare - te guest QR vaapre.
- `@tensorflow/tfjs-node` install na thay to Node 20 LTS vapro.

## Match no niyam

- Fakt chalu event (active + pachhi nathi puro thayo) na Active / Used tickets ma search.
- Ek j vyakti na ghana tickets (alag raat) hoy to "Active" ane aaj ni passDate vado ticket pasand thay.
- Auto-entry fakt tyare j jyare match clear hoy ane biji alag vyakti jevo na lage.
  Nahi to app "Not recognised" kahe ane guest QR vapre.

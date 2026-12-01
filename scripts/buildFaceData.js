// scripts/buildFaceData.js
//
// Makes the 128-number face "fingerprint" of every attendee's profile photo,
// so the Scanner app's Face Scan can recognise them at the gate.
//
//   node scripts/buildFaceData.js          -> only tickets that are new or
//                                             whose photo changed
//   node scripts/buildFaceData.js --all    -> redo every ticket
//
// Run it on YOUR computer (the heavy face library is NOT part of the live
// server). It needs the same .env as the backend (MONGO_URI, PUBLIC_API_URL)
// and, once:
//
//   npm i --no-save @vladmandic/face-api @tensorflow/tfjs-node
//
// (--no-save keeps these libraries out of package.json, so the live server
// never tries to install them.) Run it again whenever new photos came in,
// for example every morning of the event.
require("dotenv").config();

const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const sharp = require("sharp");

let tf;
let faceapi;
try {
  tf = require("@tensorflow/tfjs-node");
  faceapi = require("@vladmandic/face-api");
} catch (error) {
  console.error(
    "\nFace libraries are missing. Run this once, then try again:\n" +
      "  npm i --no-save @vladmandic/face-api @tensorflow/tfjs-node\n"
  );
  process.exit(1);
}

const connectDB = require("../config/db");
const BookingTicket = require("../models/bookingTicket.model");
const { UPLOAD_ROOT } = require("../config/uploadPaths");

const MODEL_DIR = path.join(
  path.dirname(require.resolve("@vladmandic/face-api/package.json")),
  "model"
);

// Photo files live in uploads/ on the server. If this computer has the
// folder, read from it; otherwise download the photo from its public URL.
const loadImageBuffer = async (url) => {
  const marker = "/uploads/";
  const at = url.indexOf(marker);
  if (at !== -1) {
    const rel = decodeURIComponent(url.slice(at + marker.length).split("?")[0]);
    const local = path.join(UPLOAD_ROOT, rel);
    if (local.startsWith(UPLOAD_ROOT) && fs.existsSync(local)) {
      return fs.readFileSync(local);
    }
  }
  if (/^https?:\/\//i.test(url)) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return Buffer.from(await response.arrayBuffer());
  }
  throw new Error("image file not found");
};

const round5 = (n) => Math.round(n * 1e5) / 1e5;

// Returns the 128 numbers, or null when no face could be found in the photo.
const describePhoto = async (buffer) => {
  // Upright (phone photos carry a rotation flag), not huge, plain JPEG.
  const jpeg = await sharp(buffer)
    .rotate()
    .resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 90 })
    .toBuffer();

  const tensor = tf.node.decodeImage(jpeg, 3);
  try {
    let result = await faceapi
      .detectSingleFace(tensor, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.4 }))
      .withFaceLandmarks()
      .withFaceDescriptor();

    if (!result) {
      result = await faceapi
        .detectSingleFace(
          tensor,
          new faceapi.TinyFaceDetectorOptions({ inputSize: 512, scoreThreshold: 0.3 })
        )
        .withFaceLandmarks()
        .withFaceDescriptor();
    }
    return result ? Array.from(result.descriptor).map(round5) : null;
  } finally {
    tf.dispose(tensor);
  }
};

const run = async () => {
  const redoAll = process.argv.includes("--all");

  await connectDB();
  await faceapi.tf.setBackend("tensorflow");
  await faceapi.tf.ready();
  await faceapi.nets.ssdMobilenetv1.loadFromDisk(MODEL_DIR);
  await faceapi.nets.tinyFaceDetector.loadFromDisk(MODEL_DIR);
  await faceapi.nets.faceLandmark68Net.loadFromDisk(MODEL_DIR);
  await faceapi.nets.faceRecognitionNet.loadFromDisk(MODEL_DIR);

  const cursor = BookingTicket.find({
    status: { $in: ["Active", "Used"] },
    "attendee.profileImage": { $nin: [null, ""] },
  })
    .select("+attendee.faceSourceImage")
    .lean()
    .cursor();

  const stats = { done: 0, skipped: 0, noFace: 0, failed: 0 };
  const noFace = [];

  for await (const ticket of cursor) {
    const url = ticket.attendee.profileImage;

    if (!redoAll && ticket.attendee.faceSourceImage === url) {
      stats.skipped += 1;
      continue;
    }

    try {
      const descriptor = await describePhoto(await loadImageBuffer(url));

      // An empty list = "looked, no face found" so it is not retried on
      // every run (the app ignores it; use --all to retry).
      await BookingTicket.updateOne(
        { _id: ticket._id },
        {
          $set: {
            "attendee.faceDescriptor": descriptor || [],
            "attendee.faceSourceImage": url,
          },
        }
      );

      if (descriptor) {
        stats.done += 1;
      } else {
        stats.noFace += 1;
        noFace.push(`${ticket.ticketNumber} (${ticket.attendee.name || "-"})`);
      }
    } catch (error) {
      stats.failed += 1;
      console.warn(`  ! ${ticket.ticketNumber}: ${error.message}`);
    }

    if ((stats.done + stats.noFace + stats.failed) % 25 === 0) {
      console.log(`  ...${stats.done + stats.noFace + stats.failed} processed`);
    }
  }

  console.log("\n===== Face data =====");
  console.log(`Fingerprints made : ${stats.done}`);
  console.log(`Already up to date: ${stats.skipped}`);
  console.log(`No face in photo  : ${stats.noFace}`);
  console.log(`Failed (retry)    : ${stats.failed}`);
  if (noFace.length) {
    console.log("\nThese guests need a clearer photo (they can still use the QR):");
    noFace.forEach((line) => console.log("  - " + line));
  }

  await mongoose.disconnect();
};

run().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});

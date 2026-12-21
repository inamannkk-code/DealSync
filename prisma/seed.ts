import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";
import {
  encryptText,
  generateApiKey,
  hashPassword,
  sha256Hex,
} from "../src/lib/crypto";
import { DEFAULT_PERMISSIONS_BY_ROLE } from "../src/lib/permissions";
import { generateSyntheticCallWav, getStorageDir } from "../src/lib/storage";

const prisma = new PrismaClient();

function writeSeedWav(filename: string, durationSec: number, seed: number) {
  const dir = getStorageDir();
  const fullPath = path.join(dir, filename);
  if (!fs.existsSync(fullPath)) {
    const wav = generateSyntheticCallWav(durationSec, seed);
    fs.writeFileSync(fullPath, wav);
  }
  const bytes = fs.readFileSync(fullPath);
  return {
    audioUrl: `/api/audio/${filename}`,
    audioHash: sha256Hex(bytes),
  };
}

async function main() {
  console.log("[seed] Starting CallSync CRM seed...");

  // 1. Users (Admin, Manager, Salesperson)
  const admin = await prisma.user.upsert({
    where: { email: "admin@callsync.in" },
    update: {},
    create: {
      email: "admin@callsync.in",
      name: "Arjun Malhotra",
      passwordHash: hashPassword("CallSync@2026"),
      role: "ADMIN",
      permissionsJson: JSON.stringify(DEFAULT_PERMISSIONS_BY_ROLE.ADMIN),
      phone: "9810011001",
    },
  });

  const manager = await prisma.user.upsert({
    where: { email: "manager@callsync.in" },
    update: {},
    create: {
      email: "manager@callsync.in",
      name: "Priya Nair",
      passwordHash: hashPassword("Manager@2026"),
      role: "MANAGER",
      permissionsJson: JSON.stringify(DEFAULT_PERMISSIONS_BY_ROLE.MANAGER),
      phone: "9810011002",
    },
  });

  const salesRep = await prisma.user.upsert({
    where: { email: "sales@callsync.in" },
    update: {},
    create: {
      email: "sales@callsync.in",
      name: "Rohan Deshmukh",
      passwordHash: hashPassword("Sales@2026"),
      role: "SALESPERSON",
      permissionsJson: JSON.stringify(DEFAULT_PERMISSIONS_BY_ROLE.SALESPERSON),
      phone: "9810011003",
    },
  });

  // 2. App Settings
  const existingSettings = await prisma.appSetting.findUnique({ where: { id: "default" } });
  if (!existingSettings) {
    const apiKey = generateApiKey("cs_live_");
    await prisma.appSetting.create({
      data: {
        id: "default",
        companyName: "CallSync Packaging & Industrial Pvt. Ltd.",
        companyGstin: "07AABCC4829F1Z5",
        companyAddress: "Plot 42, Okhla Industrial Area Phase II, New Delhi 110020",
        companyPhone: "+91 11 4012 8800",
        aiMode: "DEMO_MOCK",
        ollamaUrl: "http://127.0.0.1:11434",
        ollamaModel: "qwen2.5:7b",
        whisperMode: "HTTP",
        whisperEndpoint: "http://127.0.0.1:8000/transcribe",
        whisperCliPath: "faster-whisper",
        minCallDurationSec: 15,
        defaultTaxRate: 18,
        requireConsent: true,
        encryptAudioAtRest: false,
        apiKeyPrefix: apiKey.slice(0, 14),
        apiKeyEncrypted: encryptText(apiKey),
        apiKeyHash: sha256Hex(apiKey),
      },
    });
  }

  // 3. Registered Android Device (Dual-SIM)
  const deviceKey = "cs_dev_demo_pixel8_9f3a81e7b2c4";
  const device = await prisma.device.upsert({
    where: { deviceIdentifier: "android-pixel8-sales01" },
    update: {},
    create: {
      name: "Sales Floor Pixel 8",
      deviceIdentifier: "android-pixel8-sales01",
      apiKeyHash: sha256Hex(deviceKey),
      keyPrefix: deviceKey.slice(0, 14),
      simSlotsJson: JSON.stringify([
        { slot: 1, label: "Business Primary", carrier: "Airtel", phoneNumber: "+91 98100 11003" },
        { slot: 2, label: "Support / Dispatch", carrier: "Jio", phoneNumber: "+91 98100 11004" },
      ]),
      assignedUserId: salesRep.id,
      status: "ACTIVE",
      appVersion: "1.0.0-alpha",
      pendingQueueCount: 0,
      lastSyncAt: new Date(Date.now() - 8 * 60 * 1000),
    },
  });

  // Only seed sample CRM records if DB has zero calls (fully idempotent)
  const existingCalls = await prisma.callRecord.count();
  if (existingCalls > 0) {
    console.log(`[seed] Existing ${existingCalls} call records found; skipping CRM seed.`);
    return;
  }

  const now = Date.now();
  const min = 60 * 1000;
  const hour = 60 * min;
  const day = 24 * hour;

  // --- Leads ---
  const sharmaLead = await prisma.lead.create({
    data: {
      phone: "9811245678",
      contactName: "Rajesh Sharma",
      firmName: "Sharma Enterprises",
      billingName: "Sharma Enterprises Pvt. Ltd.",
      gstinEncrypted: encryptText("07AADCS7821K1Z8"),
      deliveryAddress: "B-14, Naraina Industrial Area Phase I, New Delhi 110028",
      city: "New Delhi",
      status: "FOLLOW_UP",
      pipelineStage: "NEGOTIATION",
      dealValue: 28850,
      preferencesJson: JSON.stringify({
        language: "hinglish",
        paymentTerms: "30 days credit",
        preferredPackaging: "5-Ply Kraft",
      }),
      notes: "Regular packaging buyer from West Delhi. Prefers GST PDF quotes on WhatsApp.",
      ownerId: salesRep.id,
    },
  });

  const vermaLead = await prisma.lead.create({
    data: {
      phone: "9820133419",
      contactName: "Sandeep Verma",
      firmName: "Verma Traders",
      billingName: "Verma Traders",
      deliveryAddress: "Gala 8, Bhiwandi Logistics Park, Thane 421302",
      city: "Thane",
      status: "NEW",
      pipelineStage: "NEW_LEAD",
      dealValue: 0,
      preferencesJson: JSON.stringify({ language: "hi" }),
      notes: "Missed inbound call — possible bulk carton inquiry.",
      ownerId: salesRep.id,
    },
  });

  const patelLead = await prisma.lead.create({
    data: {
      phone: "9924088210",
      contactName: "Kiran Patel",
      firmName: "Patel Hardware & Sanitary",
      billingName: "Patel Hardware & Sanitary LLP",
      gstinEncrypted: encryptText("24AABFP9921M1Z2"),
      deliveryAddress: "Plot 112, GIDC Vatva, Ahmedabad 382445",
      city: "Ahmedabad",
      status: "WON",
      pipelineStage: "WON",
      dealValue: 50787.2,
      preferencesJson: JSON.stringify({ language: "en", paymentTerms: "Advance 50%" }),
      notes: "Fast decision maker. Confirmed brass ball valve order.",
      ownerId: manager.id,
    },
  });

  const mehtaLead = await prisma.lead.create({
    data: {
      phone: "9876511204",
      contactName: "Neha Mehta",
      firmName: "Mehta Agro Foods",
      billingName: "Mehta Agro Foods Pvt. Ltd.",
      gstinEncrypted: encryptText("27AAACM5541D1Z9"),
      deliveryAddress: "Survey 29, Chakan MIDC Phase II, Pune 410501",
      city: "Pune",
      status: "ACTIVE",
      pipelineStage: "QUOTE_SENT",
      dealValue: 17110,
      preferencesJson: JSON.stringify({ language: "en", paymentTerms: "15 days net" }),
      notes: "Interested in quarterly supply contract for kraft pouches.",
      ownerId: salesRep.id,
    },
  });

  const kulkarniLead = await prisma.lead.create({
    data: {
      phone: "9765422980",
      contactName: "Vikram Kulkarni",
      firmName: "Kulkarni Industrial Supplies",
      billingName: "Kulkarni Industrial Supplies",
      gstinEncrypted: encryptText("27ABCPK2298E1Z4"),
      deliveryAddress: "Unit 5, Bhosari MIDC, Pimpri-Chinchwad, Pune 411026",
      city: "Pune",
      status: "ACTIVE",
      pipelineStage: "NEGOTIATION",
      dealValue: 315060,
      preferencesJson: JSON.stringify({
        language: "hinglish",
        paymentTerms: "45 days LC",
        preferredDelivery: "Evening slot after 5 PM",
      }),
      notes: "High-value repeat buyer. Orders 200L HDPE drums every 6 weeks.",
      ownerId: admin.id,
    },
  });

  // --- Historical Completed Order for Kulkarni (for AI Repeat-Customer Context) ---
  const kulkarniPastOrder = await prisma.quotationOrOrder.create({
    data: {
      referenceCode: "OR-2026-0094",
      leadId: kulkarniLead.id,
      ownerId: admin.id,
      type: "ORDER",
      status: "COMPLETED",
      pipelineStage: "WON",
      subtotalAmount: 222500,
      taxRate: 18,
      taxAmount: 40050,
      totalAmount: 262550,
      notes: "Delivered to Bhosari MIDC Gate 2.",
      createdAt: new Date(now - 38 * day),
      items: {
        create: [
          {
            productName: "HDPE Drum",
            sizeOrSpec: "200L Closed Top, Food Grade",
            quantity: 250,
            unit: "drums",
            unitPrice: 890,
            priceType: "CONFIRMED",
            confidence: 1,
            needsVerification: false,
          },
        ],
      },
    },
  });

  // --- 6 Realistic Calls + Playable WAV files ---
  const wav1 = writeSeedWav("seed-sharma-corrugated.wav", 112, 11);
  const call1 = await prisma.callRecord.create({
    data: {
      leadId: sharmaLead.id,
      assignedUserId: salesRep.id,
      deviceId: device.id,
      phoneNumber: "9811245678",
      direction: "INBOUND",
      durationSec: 112,
      simSlot: 1,
      audioUrl: wav1.audioUrl,
      audioHash: wav1.audioHash,
      recordingConsent: true,
      consentNote: "Standard IVR recording notice announced",
      isPersonal: false,
      status: "NEEDS_REVIEW",
      syncStatus: "SYNCED",
      intent: "QUOTATION_REQUEST",
      language: "hinglish",
      summary:
        "Sharma Enterprises requested a GST quotation for 500 5-Ply Corrugated Boxes (18×12×10\") and 200 BOPP Tapes. Box price of ₹42.50 needs verification against audio at 01:24.",
      transcriptJson: JSON.stringify([
        {
          speaker: "CUSTOMER",
          text: "Hello Rohan ji, Sharma Enterprises se Rajesh bol raha hoon. 500 pieces 5-ply corrugated box chahiye, size 18×12×10 inch.",
          startSec: 4,
          endSec: 18,
          highlights: ["Sharma Enterprises", "500 pieces", "5-ply corrugated box", "18×12×10 inch"],
        },
        {
          speaker: "REP",
          text: "Ji Rajesh ji, bilkul ready stock hai. Uske saath BOPP tape bhi chahiye kya? 48mm roll ₹38 mein de denge.",
          startSec: 21,
          endSec: 36,
          highlights: ["BOPP tape", "₹38"],
        },
        {
          speaker: "CUSTOMER",
          text: "Haan, 200 roll BOPP packaging tape add kar lijiye. Aur Naraina Phase I wale address pe billing bhejna.",
          startSec: 40,
          endSec: 59,
          highlights: ["200 roll", "BOPP packaging tape", "Naraina Phase I"],
        },
        {
          speaker: "REP",
          text: "Box ka rate pichle hafte ₹44 tha, 500 qty ke liye main ₹42.50 try karta hoon — confirm karke quote WhatsApp kar deta hoon.",
          startSec: 84,
          endSec: 98,
          highlights: ["₹44", "₹42.50", "WhatsApp"],
        },
        {
          speaker: "CUSTOMER",
          text: "Theek hai bhai, aaj shaam tak GST PDF quote bhej do, kal morning final kar denge.",
          startSec: 100,
          endSec: 110,
          highlights: ["GST PDF quote", "kal morning"],
        },
      ]),
      fieldConfidenceJson: JSON.stringify({
        firmName: 0.96,
        billingName: 0.88,
        deliveryAddress: 0.91,
        intent: 0.95,
        followUpPromise: 0.89,
        overall: 0.81,
      }),
      confidenceScore: 0.81,
      followUpPromise: "Send GST quotation PDF on WhatsApp by evening",
      followUpDueAt: new Date(now + 4 * hour),
      aiEngineUsed: "DEMO_MOCK",
      intelligenceJson: JSON.stringify({
        isRepeatCustomer: false,
        leadId: sharmaLead.id,
        firmName: "Sharma Enterprises",
        totalCalls: 1,
        totalOrders: 0,
        totalRevenue: 0,
        sameAsLastOrderDetected: false,
        sameAsLastOrderItems: [],
        historicalPriceHints: [],
        upsellOpportunities: [
          {
            title: "Suggest Stretch Wrap Film (500mm × 23μm)",
            reason: "Pallet wrapping upsell for buyers purchasing boxes and BOPP tape together.",
            suggestedProduct: "Stretch Wrap Film (500mm × 23μm)",
            estimatedValue: 31000,
          },
        ],
      }),
      callTimestamp: new Date(now - 22 * min),
      lineItems: {
        create: [
          {
            productName: "Corrugated Box",
            sizeOrSpec: '5-Ply Kraft, 18×12×10"',
            quantity: 500,
            unit: "pcs",
            unitPrice: 42.5,
            priceType: "NEGOTIATED",
            confidence: 0.62,
            needsVerification: true,
            audioTimestampSec: 84,
            historicalUnitPrice: 44,
          },
          {
            productName: "BOPP Packaging Tape",
            sizeOrSpec: "48mm × 65m, Transparent",
            quantity: 200,
            unit: "rolls",
            unitPrice: 38,
            priceType: "QUOTED_BY_US",
            confidence: 0.91,
            needsVerification: false,
            audioTimestampSec: 32,
          },
        ],
      },
    },
  });

  // Call 2: Missed Call — Verma Traders
  const call2 = await prisma.callRecord.create({
    data: {
      leadId: vermaLead.id,
      assignedUserId: salesRep.id,
      deviceId: device.id,
      phoneNumber: "9820133419",
      direction: "MISSED",
      durationSec: 0,
      simSlot: 1,
      recordingConsent: false,
      isPersonal: false,
      status: "NEEDS_REVIEW",
      syncStatus: "SYNCED",
      intent: "MISSED_CALL",
      language: "unknown",
      summary: "Missed inbound call from Verma Traders (Bhiwandi). Callback required to avoid lost lead.",
      confidenceScore: 1,
      followUpPromise: "Call back Verma Traders and qualify requirement",
      followUpDueAt: new Date(now - 90 * min), // Intentionally overdue!
      aiEngineUsed: "MANUAL",
      callTimestamp: new Date(now - 3 * hour),
    },
  });

  // Call 3: Synced Confirmed Order — Patel Hardware
  const wav3 = writeSeedWav("seed-patel-valves.wav", 88, 23);
  const call3 = await prisma.callRecord.create({
    data: {
      leadId: patelLead.id,
      assignedUserId: manager.id,
      deviceId: device.id,
      phoneNumber: "9924088210",
      direction: "OUTBOUND",
      durationSec: 88,
      simSlot: 1,
      audioUrl: wav3.audioUrl,
      audioHash: wav3.audioHash,
      recordingConsent: true,
      isPersonal: false,
      status: "SYNCED",
      syncStatus: "SYNCED",
      intent: "NEW_ORDER",
      language: "en",
      summary: "Confirmed order from Patel Hardware & Sanitary: 120 Brass Ball Valves @ ₹340 and 80 CPVC Elbows @ ₹28. Dispatch to GIDC Vatva.",
      transcriptJson: JSON.stringify([
        {
          speaker: "REP",
          text: "Hi Kiran, confirming your requirement for 120 Brass Ball Valves 1-inch at ₹340 confirmed rate.",
          startSec: 4,
          endSec: 16,
          highlights: ["120 Brass Ball Valves", "₹340"],
        },
        {
          speaker: "CUSTOMER",
          text: "Yes, confirmed. Also include 80 CPVC Elbows 1-inch at ₹28 each. Please bill to Patel Hardware & Sanitary LLP.",
          startSec: 19,
          endSec: 36,
          highlights: ["80 CPVC Elbows", "₹28", "Patel Hardware & Sanitary LLP"],
        },
        {
          speaker: "REP",
          text: "Done. We will generate order confirmation OR-2026-0001 and share proforma for 50% advance.",
          startSec: 41,
          endSec: 54,
          highlights: ["OR-2026-0001", "50% advance"],
        },
      ]),
      fieldConfidenceJson: JSON.stringify({
        firmName: 0.99,
        billingName: 0.98,
        deliveryAddress: 0.94,
        intent: 0.98,
        overall: 0.96,
      }),
      confidenceScore: 0.96,
      followUpPromise: "Share dispatch LR number after 50% advance receipt",
      followUpDueAt: new Date(now + 26 * hour),
      aiEngineUsed: "DEMO_MOCK",
      callTimestamp: new Date(now - 5 * hour),
      lineItems: {
        create: [
          {
            productName: "Brass Ball Valve",
            sizeOrSpec: "1 inch, Heavy Duty BSP",
            quantity: 120,
            unit: "pcs",
            unitPrice: 340,
            priceType: "CONFIRMED",
            confidence: 0.97,
            needsVerification: false,
            audioTimestampSec: 11,
          },
          {
            productName: "CPVC Elbow",
            sizeOrSpec: "1 inch, SDR 11",
            quantity: 80,
            unit: "pcs",
            unitPrice: 28,
            priceType: "CONFIRMED",
            confidence: 0.94,
            needsVerification: false,
            audioTimestampSec: 25,
          },
        ],
      },
    },
  });

  const patelOrder = await prisma.quotationOrOrder.create({
    data: {
      referenceCode: "OR-2026-0001",
      leadId: patelLead.id,
      callRecordId: call3.id,
      ownerId: manager.id,
      type: "ORDER",
      status: "APPROVED",
      pipelineStage: "WON",
      subtotalAmount: 43040,
      taxRate: 18,
      taxAmount: 7747.2,
      totalAmount: 50787.2,
      notes: "50% advance pending before dispatch from warehouse.",
      createdAt: new Date(now - 4 * hour),
    },
  });
  await prisma.lineItem.updateMany({
    where: { callRecordId: call3.id },
    data: { quoteId: patelOrder.id },
  });

  // Call 4: Synced Quotation — Mehta Agro Foods
  const wav4 = writeSeedWav("seed-mehta-pouches.wav", 74, 37);
  const call4 = await prisma.callRecord.create({
    data: {
      leadId: mehtaLead.id,
      assignedUserId: salesRep.id,
      deviceId: device.id,
      phoneNumber: "9876511204",
      direction: "INBOUND",
      durationSec: 74,
      simSlot: 2,
      audioUrl: wav4.audioUrl,
      audioHash: wav4.audioHash,
      recordingConsent: true,
      isPersonal: false,
      status: "SYNCED",
      syncStatus: "SYNCED",
      intent: "QUOTATION_REQUEST",
      language: "en",
      summary: "Mehta Agro Foods requested 1,000 Stand-Up Kraft Pouches (500g) with zipper lock. Formal quote sent.",
      transcriptJson: JSON.stringify([
        {
          speaker: "CUSTOMER",
          text: "We need 1,000 Stand-Up Kraft Pouches, 500g capacity with clear window for our millet line.",
          startSec: 3,
          endSec: 18,
          highlights: ["1,000 Stand-Up Kraft Pouches", "500g"],
        },
        {
          speaker: "REP",
          text: "For 1,000 units our quoted rate is ₹14.50 per pouch plus 18% GST.",
          startSec: 22,
          endSec: 34,
          highlights: ["₹14.50", "18% GST"],
        },
      ]),
      fieldConfidenceJson: JSON.stringify({
        firmName: 0.95,
        billingName: 0.92,
        deliveryAddress: 0.89,
        intent: 0.96,
        overall: 0.93,
      }),
      confidenceScore: 0.93,
      followUpPromise: "Follow up on sample approval & PO",
      followUpDueAt: new Date(now + 2 * day),
      aiEngineUsed: "DEMO_MOCK",
      callTimestamp: new Date(now - 1 * day),
      lineItems: {
        create: [
          {
            productName: "Stand-Up Kraft Pouch",
            sizeOrSpec: "500g, Window Zipper Lock",
            quantity: 1000,
            unit: "pcs",
            unitPrice: 14.5,
            priceType: "QUOTED_BY_US",
            confidence: 0.95,
            needsVerification: false,
            audioTimestampSec: 26,
          },
        ],
      },
    },
  });

  const mehtaQuote = await prisma.quotationOrOrder.create({
    data: {
      referenceCode: "QT-2026-0001",
      leadId: mehtaLead.id,
      callRecordId: call4.id,
      ownerId: salesRep.id,
      type: "QUOTATION",
      status: "SENT",
      pipelineStage: "SENT",
      subtotalAmount: 14500,
      taxRate: 18,
      taxAmount: 2610,
      totalAmount: 17110,
      validUntil: new Date(now + 14 * day),
      notes: "Sample pouch dispatched via BlueDart.",
      createdAt: new Date(now - 23 * hour),
    },
  });
  await prisma.lineItem.updateMany({
    where: { callRecordId: call4.id },
    data: { quoteId: mehtaQuote.id },
  });

  // Call 5: Repeat Customer — Kulkarni Industrial Supplies ("Same order as last time")
  const wav5 = writeSeedWav("seed-kulkarni-drums.wav", 96, 51);
  const call5 = await prisma.callRecord.create({
    data: {
      leadId: kulkarniLead.id,
      assignedUserId: admin.id,
      deviceId: device.id,
      phoneNumber: "9765422980",
      direction: "INBOUND",
      durationSec: 96,
      simSlot: 1,
      audioUrl: wav5.audioUrl,
      audioHash: wav5.audioHash,
      recordingConsent: true,
      isPersonal: false,
      status: "NEEDS_REVIEW",
      syncStatus: "SYNCED",
      intent: "FOLLOW_UP",
      language: "hinglish",
      summary:
        'Repeat buyer Kulkarni Industrial Supplies asked for "same order as last time" (200L HDPE Drums), bumped to 300 drums. Verify ₹890 vs ₹865 counter-offer at 00:52.',
      transcriptJson: JSON.stringify([
        {
          speaker: "CUSTOMER",
          text: "Arjun ji, Kulkarni Industrial se bol raha hoon. Humein same order as last time chahiye — bas qty 250 se 300 drums kar do.",
          startSec: 4,
          endSec: 21,
          highlights: ["Kulkarni Industrial", "same order as last time", "300 drums"],
        },
        {
          speaker: "REP",
          text: "Sure Vikram ji, pichli baar OR-2026-0094 mein 250 HDPE Drums @ ₹890 gaya tha.",
          startSec: 25,
          endSec: 41,
          highlights: ["OR-2026-0094", "250 HDPE Drums", "₹890"],
        },
        {
          speaker: "CUSTOMER",
          text: "Haan, 300 drums pe ₹865 lagao toh aaj hi PO release kar deta hoon.",
          startSec: 52,
          endSec: 69,
          highlights: ["300 drums", "₹865", "PO release"],
        },
        {
          speaker: "REP",
          text: "Main plant se margin check karke 2 baje tak final rate confirm karta hoon.",
          startSec: 73,
          endSec: 88,
          highlights: ["2 baje", "final rate"],
        },
      ]),
      fieldConfidenceJson: JSON.stringify({
        firmName: 0.99,
        billingName: 0.97,
        deliveryAddress: 0.96,
        intent: 0.88,
        followUpPromise: 0.91,
        overall: 0.84,
      }),
      confidenceScore: 0.84,
      followUpPromise: "Confirm 300-drum margin approval (₹865 vs ₹890) by 2 PM",
      followUpDueAt: new Date(now + 2 * hour),
      aiEngineUsed: "DEMO_MOCK",
      intelligenceJson: JSON.stringify({
        isRepeatCustomer: true,
        leadId: kulkarniLead.id,
        firmName: "Kulkarni Industrial Supplies",
        totalCalls: 2,
        totalOrders: 1,
        totalRevenue: 262550,
        lastOrderRef: kulkarniPastOrder.referenceCode,
        lastOrderDate: kulkarniPastOrder.createdAt.toISOString(),
        sameAsLastOrderDetected: true,
        sameAsLastOrderItems: [
          {
            productName: "HDPE Drum",
            sizeOrSpec: "200L Closed Top, Food Grade",
            lastUnitPrice: 890,
            lastQuantity: 250,
            lastUnit: "drums",
            priceType: "CONFIRMED",
            referenceCode: "OR-2026-0094",
            date: kulkarniPastOrder.createdAt.toISOString(),
          },
        ],
        historicalPriceHints: [
          {
            productName: "HDPE Drum",
            sizeOrSpec: "200L Closed Top, Food Grade",
            lastUnitPrice: 890,
            lastQuantity: 250,
            lastUnit: "drums",
            priceType: "CONFIRMED",
            referenceCode: "OR-2026-0094",
            date: kulkarniPastOrder.createdAt.toISOString(),
          },
        ],
        upsellOpportunities: [
          {
            title: "Suggest Tamper-Evident Drum Bung Seals (Set of 100)",
            reason: "Protects bulk chemical/liquid consignments during transit.",
            suggestedProduct: "Tamper-Evident Drum Bung Seals (Set of 100)",
            estimatedValue: 4500,
          },
        ],
      }),
      callTimestamp: new Date(now - 95 * min),
      lineItems: {
        create: [
          {
            productName: "HDPE Drum",
            sizeOrSpec: "200L Closed Top, Food Grade",
            quantity: 300,
            unit: "drums",
            unitPrice: 890,
            priceType: "CUSTOMER_REQUESTED",
            confidence: 0.58,
            needsVerification: true,
            audioTimestampSec: 52,
            historicalUnitPrice: 890,
          },
        ],
      },
    },
  });

  // Call 6: Personal / Ignored Call
  const wav6 = writeSeedWav("seed-personal-call.wav", 24, 67);
  await prisma.callRecord.create({
    data: {
      assignedUserId: salesRep.id,
      deviceId: device.id,
      phoneNumber: "9810000112",
      direction: "INBOUND",
      durationSec: 24,
      simSlot: 2,
      audioUrl: wav6.audioUrl,
      audioHash: wav6.audioHash,
      recordingConsent: true,
      isPersonal: true,
      status: "IGNORED",
      syncStatus: "SYNCED",
      intent: "PERSONAL",
      language: "hinglish",
      summary: "Personal call separated from business pipeline automatically.",
      transcriptJson: JSON.stringify([
        {
          speaker: "CUSTOMER",
          text: "Haan ghar aate waqt dahi aur bread le aana.",
          startSec: 2,
          endSec: 9,
        },
        {
          speaker: "REP",
          text: "Theek hai, main 7:30 tak pahunchta hoon.",
          startSec: 11,
          endSec: 18,
        },
      ]),
      confidenceScore: 0.96,
      aiEngineUsed: "DEMO_MOCK",
      callTimestamp: new Date(now - 2 * day),
    },
  });

  // --- Follow-Up Tasks (including 1 overdue for Verma Traders) ---
  await prisma.followUpTask.createMany({
    data: [
      {
        leadId: vermaLead.id,
        callRecordId: call2.id,
        assignedUserId: salesRep.id,
        title: "Return missed call — Verma Traders (Bhiwandi)",
        notes: "Missed at peak hours; prioritize callback.",
        priority: "HIGH",
        dueAt: new Date(now - 90 * min),
        completed: false,
      },
      {
        leadId: sharmaLead.id,
        callRecordId: call1.id,
        assignedUserId: salesRep.id,
        title: "Send GST quotation PDF to Rajesh Sharma on WhatsApp",
        notes: "Verify ₹42.50 box price with warehouse before sending.",
        priority: "HIGH",
        dueAt: new Date(now + 4 * hour),
        completed: false,
      },
      {
        leadId: kulkarniLead.id,
        callRecordId: call5.id,
        assignedUserId: admin.id,
        title: "Approve 300-drum rate (₹865 counter vs ₹890 list)",
        notes: "Repeat buyer OR-2026-0094.",
        priority: "HIGH",
        dueAt: new Date(now + 2 * hour),
        completed: false,
      },
      {
        leadId: patelLead.id,
        callRecordId: call3.id,
        assignedUserId: manager.id,
        title: "Verify 50% advance payment & share dispatch LR",
        priority: "MEDIUM",
        dueAt: new Date(now + 1 * day),
        completed: false,
      },
    ],
  });

  // --- Sample AI Correction Log (demonstrates continuous learning loop) ---
  await prisma.correctionLog.createMany({
    data: [
      {
        callRecordId: call3.id,
        userId: manager.id,
        entityType: "LINE_ITEM",
        fieldName: "unitPrice:Brass Ball Valve",
        aiValue: "335",
        correctedValue: "340",
        language: "en",
      },
      {
        callRecordId: call4.id,
        userId: salesRep.id,
        entityType: "LEAD",
        fieldName: "firmName",
        aiValue: "Mehta Foods",
        correctedValue: "Mehta Agro Foods",
        language: "en",
      },
    ],
  });

  // --- Sample Audit Logs ---
  await prisma.auditLog.createMany({
    data: [
      {
        userId: admin.id,
        actorLabel: admin.email,
        action: "SYSTEM_SEED",
        entityType: "AppSetting",
        entityId: "default",
        metadataJson: JSON.stringify({ aiMode: "DEMO_MOCK", recordsSeeded: 6 }),
      },
      {
        userId: manager.id,
        actorLabel: manager.email,
        action: "CALL_APPROVE",
        entityType: "QuotationOrOrder",
        entityId: patelOrder.referenceCode,
        metadataJson: JSON.stringify({ totalAmount: 50787.2 }),
      },
    ],
  });

  console.log(
    `[seed] Complete! Seeded 3 users, 1 device, 5 leads, 6 calls (+WAV audio), 3 quotes/orders, 4 follow-up tasks.`
  );
  console.log(`[seed] Demo accounts: admin@callsync.in / CallSync@2026 | manager@callsync.in / Manager@2026 | sales@callsync.in / Sales@2026`);
  console.log(`[seed] Demo Android device token: ${deviceKey}`);
}

main()
  .catch((err) => {
    console.error("[seed] Error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

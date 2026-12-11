/**
 * ============================================================================
 * NATIONAL MOOT COURT COMPETITION (NMCC) – FIRST EDITION | 2027
 * Jointly Organised by VIDHIORA & LEGEX LEO
 * ============================================================================
 */

require('dotenv').config();
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const cloudinary = require('cloudinary').v2;
const nodemailer = require('nodemailer');

const BACKEND_CAPTIONS = {
  cloudinaryFolder: 'nmcc-2027-payment-receipts',
  duplicateUtrMessage:
    'Duplicate UTR / Transaction Reference detected. Contact vidhiora.official@gmail.com if you believe this is an error.',
  duplicateEmailMessage:
    'A team is already registered with this Captain Email address.',
  missingFieldsMessage:
    'Incomplete registration payload. Ensure all institution, team member, UTR, and payment screenshot fields are provided.',
  registrationReceivedSubject: (regId, teamName) =>
    `[NMCC 2027] Registration Logged (${regId}) – ${teamName}`,
  registrationReceivedBody: (reg) => `
    <div style="font-family: Georgia, serif; color: #1E1E24; max-width: 600px; margin: auto; border: 1px solid #E4DACB; padding: 24px; background: #FAF8F3;">
      <h2 style="color: #5B1325; margin-bottom: 4px;">National Moot Court Competition (NMCC) – 2027</h2>
      <p style="font-style: italic; color: #B08D57; margin-top: 0;">Where Advocacy Meets Justice.</p>
      <hr style="border: none; border-top: 1px solid #E4DACB; margin: 16px 0;" />
      <p>Dear <strong>${reg.speaker1.name}</strong> &amp; Team <strong>${reg.teamName}</strong>,</p>
      <p>Thank you for registering for NMCC 2027, jointly organised by <strong>VIDHIORA</strong> and <strong>LEGEX LEO</strong>.</p>
      <div style="background: #F4EFE6; padding: 14px; border-left: 4px solid #5B1325; margin: 16px 0;">
        <p style="margin: 4px 0;"><strong>Registration ID:</strong> ${reg.registrationId}</p>
        <p style="margin: 4px 0;"><strong>Institution:</strong> ${reg.institutionName}</p>
        <p style="margin: 4px 0;"><strong>Tier &amp; Fee:</strong> ${reg.tierName} (${reg.feePaid})</p>
        <p style="margin: 4px 0;"><strong>UTR / Reference:</strong> ${reg.utrNumber}</p>
        <p style="margin: 4px 0;"><strong>Status:</strong> Payment Verification Pending</p>
      </div>
      <p style="margin-top: 24px; font-size: 13px; color: #555;">Warm regards,<br/><strong>Organising Committee, NMCC 2027</strong></p>
    </div>
  `,
  statusUpdatedSubject: (regId, status) =>
    `[NMCC 2027] ${status} – Registration ID ${regId}`,
  statusUpdatedBody: (reg, status) => `
    <div style="font-family: Georgia, serif; color: #1E1E24; max-width: 600px; margin: auto; border: 1px solid #E4DACB; padding: 24px; background: #FAF8F3;">
      <h2 style="color: #5B1325;">NMCC 2027 • Payment Verification Update</h2>
      <p>Dear Team <strong>${reg.teamName}</strong> (${reg.registrationId}),</p>
      <p>Your registration payment verification status has been updated to: <strong>${status}</strong>.</p>
      <p style="margin-top: 24px; font-size: 13px; color: #555;">Regards,<br/><strong>Secretariat, NMCC 2027</strong></p>
    </div>
  `
};

const ALLOWED_ORIGINS = [
  'https://nmcc-2027-portal-gb23.onrender.com/',
  'https://dhikrit.tech',
  'https://www.dhikrit.tech',
  'https://anurag037k.github.io',
  'http://localhost:3000',
  'http://127.0.0.1:5500'
];

const app = express();
app.use(
  cors({
    origin: (origin, callback) => {
      if (
        !origin ||
        ALLOWED_ORIGINS.includes(origin) ||
        origin.endsWith('.onrender.com') ||
        origin.endsWith('.netlify.app') ||
        origin.endsWith('.vercel.app')
      ) {
        return callback(null, true);
      }
      return callback(new Error('Not allowed by CORS'));
    }
  })
);
app.use(express.json({ limit: '10mb' }));

// Serve static frontend files and QR images (qr-1000.jpeg, qr-1200.jpeg, qr-1400.jpeg)
app.use(express.static(__dirname));

if (process.env.MONGODB_URI) {
  mongoose
    .connect(process.env.MONGODB_URI)
    .then(() => console.log('Connected to MongoDB Atlas'))
    .catch((err) => console.error('MongoDB connection error:', err));
} else {
  console.warn('MONGODB_URI is not set yet. Configure it in Render Environment Variables.');
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

let mailTransporter = null;
if (process.env.SMTP_USER && process.env.SMTP_PASS) {
  mailTransporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
}

async function sendNotificationEmail(to, subject, html) {
  if (!mailTransporter || !to) return;
  try {
    await mailTransporter.sendMail({
      from: `"NMCC 2027 • VIDHIORA × LEGEX LEO" <${process.env.SMTP_USER}>`,
      to,
      subject,
      html
    });
  } catch (err) {
    console.error('Email send warning:', err.message);
  }
}

const MemberSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    year: { type: String, required: true },
    email: { type: String, required: true },
    phone: { type: String, required: true }
  },
  { _id: false }
);

const RegistrationSchema = new mongoose.Schema(
  {
    registrationId: { type: String, required: true, unique: true, index: true },
    institutionName: { type: String, required: true },
    institutionCity: { type: String, required: true },
    programmeType: { type: String, required: true },
    teamName: { type: String, required: true },
    captainEmail: { type: String, required: true, unique: true, lowercase: true, trim: true },
    captainPhone: { type: String, required: true },
    speaker1: { type: MemberSchema, required: true },
    speaker2: { type: MemberSchema, required: true },
    researcher: { type: MemberSchema, required: true },
    tierName: { type: String, required: true },
    feePaid: { type: String, required: true },
    feeAmount: { type: Number, required: true },
    utrNumber: { type: String, required: true, unique: true, trim: true },
    paymentDate: { type: String, required: true },
    payerName: { type: String, required: true },
    screenshotUrl: { type: String, required: true },
    status: {
      type: String,
      enum: ['Payment Verification Pending', 'Payment Verified', 'Payment Rejected'],
      default: 'Payment Verification Pending'
    }
  },
  { timestamps: true }
);

const SettingsSchema = new mongoose.Schema({
  key: { type: String, default: 'global', unique: true },
  lastSlotCap: { type: Number, default: 15 },
  registrationsOpen: { type: Boolean, default: true },
  publicConfig: {
    type: mongoose.Schema.Types.Mixed,
    default: () => ({ captions: {}, upi: {} })
  }
});

const Registration = mongoose.model('Registration', RegistrationSchema);
const Settings = mongoose.model('Settings', SettingsSchema);

async function getGlobalSettings() {
  let settings = await Settings.findOne({ key: 'global' });
  if (!settings) {
    settings = await Settings.create({
      key: 'global',
      lastSlotCap: 15,
      registrationsOpen: true,
      publicConfig: { captions: {}, upi: {} }
    });
  }
  return settings;
}

function authenticateRole(passcode) {
  if (!passcode) return null;
  if (process.env.ADMIN_SECRET && passcode === process.env.ADMIN_SECRET) {
    return 'super_admin';
  }
  if (
    (process.env.STAFF_SECRET && passcode === process.env.STAFF_SECRET) ||
    (process.env.PARTNER_SECRET && passcode === process.env.PARTNER_SECRET)
  ) {
    return 'staff_verifier';
  }
  return null;
}

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'admin.html'));
});

app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

app.post('/api/nmcc', async (req, res) => {
  try {
    const { action } = req.body;

    if (action === 'getPublicSummary') {
      const settings = await getGlobalSettings();
      const activeCount = await Registration.countDocuments({
        status: { $ne: 'Payment Rejected' }
      });
      return res.status(200).json({
        success: true,
        activeCount,
        lastSlotCap: settings.lastSlotCap,
        registrationsOpen: settings.registrationsOpen,
        publicConfig: settings.publicConfig || {}
      });
    }

    if (action === 'trackStatus') {
      const regId = String(req.body.registrationId || '').trim().toUpperCase();
      if (!regId) {
        return res.status(400).json({ success: false, message: 'Registration ID is required.' });
      }
      const reg = await Registration.findOne({ registrationId: regId }).select(
        'registrationId teamName institutionName tierName feePaid status createdAt'
      );
      if (!reg) {
        return res.status(404).json({ success: false, message: 'Registration ID not found.' });
      }
      return res.status(200).json({ success: true, registration: reg });
    }

    if (action === 'verifyAdmin') {
      const role = authenticateRole(req.body.passcode);
      if (!role) {
        return res.status(401).json({ success: false, message: 'Invalid Admin or Staff passcode.' });
      }
      return res.status(200).json({ success: true, role });
    }

    if (action === 'getRegistrations') {
      const role = authenticateRole(req.body.passcode);
      if (!role) {
        return res.status(401).json({ success: false, message: 'Unauthorised access.' });
      }
      const settings = await getGlobalSettings();
      const registrations = await Registration.find().sort({ createdAt: -1 });
      return res.status(200).json({
        success: true,
        role,
        registrations,
        lastSlotCap: settings.lastSlotCap,
        registrationsOpen: settings.registrationsOpen,
        publicConfig: settings.publicConfig || {}
      });
    }

    if (action === 'updateStatus') {
      const role = authenticateRole(req.body.passcode);
      if (!role) {
        return res.status(401).json({ success: false, message: 'Unauthorised access.' });
      }
      const { registrationId, status } = req.body;
      const allowedStatuses = ['Payment Verification Pending', 'Payment Verified', 'Payment Rejected'];
      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({ success: false, message: 'Invalid status value.' });
      }

      const updated = await Registration.findOneAndUpdate(
        { registrationId },
        { status },
        { new: true }
      );
      if (!updated) {
        return res.status(404).json({ success: false, message: 'Team not found.' });
      }

      await sendNotificationEmail(
        updated.captainEmail,
        BACKEND_CAPTIONS.statusUpdatedSubject(updated.registrationId, status),
        BACKEND_CAPTIONS.statusUpdatedBody(updated, status)
      );

      return res.status(200).json({ success: true, registration: updated });
    }

    if (action === 'updateSettings') {
      const role = authenticateRole(req.body.passcode);
      if (role !== 'super_admin') {
        return res.status(403).json({ success: false, message: 'Only Admin can modify settings or public page content.' });
      }
      const settings = await getGlobalSettings();
      if (typeof req.body.lastSlotCap === 'number' && req.body.lastSlotCap >= 0) {
        settings.lastSlotCap = req.body.lastSlotCap;
      }
      if (typeof req.body.registrationsOpen === 'boolean') {
        settings.registrationsOpen = req.body.registrationsOpen;
      }
      if (req.body.publicConfig && typeof req.body.publicConfig === 'object') {
        settings.publicConfig = {
          ...(settings.publicConfig || {}),
          captions: {
            ...((settings.publicConfig && settings.publicConfig.captions) || {}),
            ...(req.body.publicConfig.captions || {})
          },
          upi: {
            ...((settings.publicConfig && settings.publicConfig.upi) || {}),
            ...(req.body.publicConfig.upi || {})
          }
        };
      }
      await settings.save();
      return res.status(200).json({
        success: true,
        lastSlotCap: settings.lastSlotCap,
        registrationsOpen: settings.registrationsOpen,
        publicConfig: settings.publicConfig
      });
    }

    const {
      institutionName,
      institutionCity,
      programmeType,
      teamName,
      captainEmail,
      captainPhone,
      speaker1,
      speaker2,
      researcher,
      tierName,
      feePaid,
      feeAmount,
      utrNumber,
      paymentDate,
      payerName,
      screenshotBase64
    } = req.body;

    if (
      !institutionName ||
      !teamName ||
      !captainEmail ||
      !speaker1?.name ||
      !speaker2?.name ||
      !researcher?.name ||
      !utrNumber ||
      !screenshotBase64
    ) {
      return res.status(400).json({ success: false, message: BACKEND_CAPTIONS.missingFieldsMessage });
    }

    const settings = await getGlobalSettings();
    const activeCount = await Registration.countDocuments({ status: { $ne: 'Payment Rejected' } });
    const totalCapacity = 10 + 40 + (settings.lastSlotCap || 15);

    if (!settings.registrationsOpen || activeCount >= totalCapacity) {
      return res.status(403).json({
        success: false,
        message: 'Registrations are closed or all available team slots have been filled.'
      });
    }

    const cleanUtr = String(utrNumber).trim();
    const cleanEmail = String(captainEmail).trim().toLowerCase();

    const existingUtr = await Registration.findOne({
      utrNumber: { $regex: new RegExp(`^${cleanUtr.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
    });
    if (existingUtr) {
      return res.status(409).json({ success: false, message: BACKEND_CAPTIONS.duplicateUtrMessage });
    }

    const existingEmail = await Registration.findOne({ captainEmail: cleanEmail });
    if (existingEmail) {
      return res.status(409).json({ success: false, message: BACKEND_CAPTIONS.duplicateEmailMessage });
    }

    const totalDocs = await Registration.countDocuments();
    const seqNum = String(totalDocs + 1).padStart(3, '0');
    const registrationId = `NMCC27-${seqNum}`;

    const uploadResult = await cloudinary.uploader.upload(screenshotBase64, {
      folder: BACKEND_CAPTIONS.cloudinaryFolder,
      public_id: `${registrationId}_${Date.now()}`,
      resource_type: 'image'
    });

    const newRegistration = await Registration.create({
      registrationId,
      institutionName,
      institutionCity,
      programmeType,
      teamName,
      captainEmail: cleanEmail,
      captainPhone,
      speaker1,
      speaker2,
      researcher,
      tierName,
      feePaid,
      feeAmount,
      utrNumber: cleanUtr,
      paymentDate,
      payerName,
      screenshotUrl: uploadResult.secure_url,
      status: 'Payment Verification Pending'
    });

    await sendNotificationEmail(
      newRegistration.captainEmail,
      BACKEND_CAPTIONS.registrationReceivedSubject(registrationId, teamName),
      BACKEND_CAPTIONS.registrationReceivedBody(newRegistration)
    );

    return res.status(201).json({
      success: true,
      registration: newRegistration
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Duplicate UTR Reference or Captain Email detected.'
      });
    }
    console.error('API Error:', err);
    return res.status(500).json({
      success: false,
      message: 'Internal server error while processing request.'
    });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`NMCC 2027 API Server running on port ${PORT}`);
});

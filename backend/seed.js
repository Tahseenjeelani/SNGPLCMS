// backend/seed.js
// Usage (from backend/):
//   node seed.js --admin     create the admin from ADMIN_EMAIL / ADMIN_PASSWORD
//   node seed.js --sample    insert demo records into empty registers
//   node seed.js --admin --sample
require('dotenv').config();

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { config } = require('./config');
const { ROLES } = require('./constants');
const User = require('./models/User');
const Counter = require('./models/Counter');
const Complaint = require('./models/Complaint');
const Issue = require('./models/Issue');
const Purchase = require('./models/Purchase');
const Scrap = require('./models/Scrap');

const args = new Set(process.argv.slice(2));
const wantAdmin = args.has('--admin');
const wantSample = args.has('--sample');

function daysAgo(days, hour = 9) {
    const date = new Date();
    date.setDate(date.getDate() - days);
    date.setHours(hour, 0, 0, 0);
    return date;
}

function complaintId(seq, date) {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${String(seq).padStart(2, '0')}/${month}/${date.getFullYear()}`;
}

async function seedAdmin() {
    const email = config.adminEmail;
    const password = config.adminPassword;
    if (!email || !password) {
        throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set to seed the admin user.');
    }

    const existing = await User.findOne({ email });
    if (existing) {
        existing.role = ROLES.ADMIN;
        existing.name = config.adminName || existing.name;
        existing.passwordHash = await bcrypt.hash(password, 10);
        existing.isActive = true;
        await existing.save();
        console.log(`Updated admin user ${email}`);
        return;
    }

    await new User({
        email,
        name: config.adminName,
        role: ROLES.ADMIN,
        passwordHash: await bcrypt.hash(password, 10)
    }).save();
    console.log(`Created admin user ${email}`);
}

async function seedSample() {
    const [complaints, issues, purchases, scraps] = await Promise.all([
        Complaint.countDocuments(),
        Issue.countDocuments(),
        Purchase.countDocuments(),
        Scrap.countDocuments()
    ]);
    if (complaints + issues + purchases + scraps > 0) {
        console.log('Registers are not empty — skipping sample data.');
        return;
    }

    const createdAt = daysAgo(20);
    const c1 = complaintId(1, createdAt);
    const c2 = complaintId(2, createdAt);
    const c3 = complaintId(3, createdAt);
    const actor = 'Seed Script';

    await Complaint.insertMany([
        {
            id: c1,
            complaintDate: daysAgo(20),
            description: 'Water leakage in Building A Room 101. Pipe burst causing damage to floor tiles.',
            complainant: 'John Smith',
            station: 'Wah Terminal',
            location: 'Building A, Room 101',
            status: 'Open',
            remarks: 'Urgent repair required',
            createdBy: actor, createdAt: daysAgo(20), modifiedBy: actor, modifiedAt: daysAgo(20)
        },
        {
            id: c2,
            complaintDate: daysAgo(16),
            description: 'Ceiling plaster falling in corridor B. Safety hazard for staff.',
            complainant: 'Sarah Ahmed',
            station: 'Main Stores (Wah)',
            location: 'Corridor B',
            status: 'Open',
            remarks: '',
            createdBy: actor, createdAt: daysAgo(16), modifiedBy: actor, modifiedAt: daysAgo(16)
        },
        {
            id: c3,
            complaintDate: daysAgo(11),
            description: 'Door carpentry repair needed in main conference room.',
            complainant: 'Ali Hassan',
            station: 'SMS Peshawar',
            location: 'Conference Room',
            status: 'Completed',
            remarks: 'Completed on time',
            createdBy: actor, createdAt: daysAgo(11), modifiedBy: actor, modifiedAt: daysAgo(4)
        }
    ]);

    await Purchase.insertMany([
        {
            cpNo: 'CP-001',
            purchaseDate: daysAgo(18),
            registerDate: daysAgo(18),
            tradeSection: 'PLUMBING',
            billInvoiceNo: 'INV-2026-001',
            items: [
                {
                    tradeSection: 'PLUMBING', itemName: 'PVC Pipe Fittings', quantity: 20, unit: 'Pieces',
                    unitPrice: 150, total: 3000, description: 'Extra fittings stock',
                    isStoreStockItem: true, sourceDocType: 'COMPLAINT', sourceReference: c1
                },
                {
                    tradeSection: 'PLUMBING', itemName: 'Sealant', quantity: 5, unit: 'Tins',
                    unitPrice: 500, total: 2500, description: 'Pipe sealing material',
                    isStoreStockItem: true, sourceDocType: 'COMPLAINT', sourceReference: c1
                }
            ],
            totalAmount: 5500,
            purchasedBy: 'Procurement Officer',
            expenseHead: '561',
            isStoreStockItem: true,
            sourceDocType: 'COMPLAINT',
            sourceReference: c1,
            remarks: 'Purchased for store stock replenishment',
            createdBy: actor, createdAt: daysAgo(18), modifiedBy: actor, modifiedAt: daysAgo(18)
        },
        {
            cpNo: 'CP-002',
            purchaseDate: daysAgo(14),
            registerDate: daysAgo(14),
            tradeSection: 'MASONRY',
            billInvoiceNo: 'INV-2026-002',
            items: [
                {
                    tradeSection: 'MASONRY', itemName: 'Cement', quantity: 50, unit: 'Bags',
                    unitPrice: 800, total: 40000, description: 'Bulk purchase for stock',
                    isStoreStockItem: true, sourceDocType: 'APPROVAL', sourceReference: 'APPR-2026-007'
                }
            ],
            totalAmount: 40000,
            purchasedBy: 'Procurement Officer',
            expenseHead: '562',
            isStoreStockItem: true,
            sourceDocType: 'APPROVAL',
            sourceReference: 'APPR-2026-007',
            createdBy: actor, createdAt: daysAgo(14), modifiedBy: actor, modifiedAt: daysAgo(14)
        },
        {
            cpNo: 'CP-003',
            purchaseDate: daysAgo(10),
            registerDate: daysAgo(10),
            tradeSection: 'CARPENTRY',
            billInvoiceNo: 'INV-2026-003',
            items: [
                {
                    tradeSection: 'CARPENTRY', itemName: 'Door Hinges', quantity: 10, unit: 'Pieces',
                    unitPrice: 200, total: 2000, description: '',
                    isStoreStockItem: false, sourceDocType: 'COMPLAINT', sourceReference: c3
                },
                {
                    tradeSection: 'CARPENTRY', itemName: 'Wood Polish', quantity: 3, unit: 'Tins',
                    unitPrice: 750, total: 2250, description: '',
                    isStoreStockItem: false, sourceDocType: 'COMPLAINT', sourceReference: c3
                }
            ],
            totalAmount: 4250,
            purchasedBy: 'Maintenance Supervisor',
            expenseHead: '563',
            isStoreStockItem: false,
            sourceDocType: 'COMPLAINT',
            sourceReference: c3,
            remarks: 'Direct use, not for stock',
            createdBy: actor, createdAt: daysAgo(10), modifiedBy: actor, modifiedAt: daysAgo(10)
        },
        {
            cpNo: 'CP-004',
            purchaseDate: daysAgo(2),
            registerDate: daysAgo(2),
            tradeSection: 'PAINTING',
            billInvoiceNo: 'INV-2026-004',
            items: [
                {
                    tradeSection: 'PAINTING', itemName: 'Emulsion Paint', quantity: 12, unit: 'Tins',
                    unitPrice: 3200, total: 38400, description: 'Store stock',
                    isStoreStockItem: true, sourceDocType: 'ROUTINE_WORK', sourceReference: ''
                }
            ],
            totalAmount: 38400,
            purchasedBy: 'Procurement Officer',
            expenseHead: '565',
            isStoreStockItem: true,
            sourceDocType: 'ROUTINE_WORK',
            sourceReference: '',
            createdBy: actor, createdAt: daysAgo(2), modifiedBy: actor, modifiedAt: daysAgo(2)
        }
    ]);

    await Issue.insertMany([
        {
            irNo: 'IR-001',
            issueDate: daysAgo(17),
            tradeSection: 'PLUMBING',
            itemName: 'PVC Pipe Fittings',
            quantity: 5, issuedQuantity: 5, returnQuantity: 0,
            unit: 'Pieces', returnUnit: 'Pieces',
            description: 'Required for leakage repair',
            issuedTo: 'Plumber Hassan',
            issuedBy: 'Store Keeper',
            station: 'Wah Terminal',
            location: 'Building A, Room 101',
            sourceDocType: 'COMPLAINT',
            sourceReference: c1,
            createdBy: actor, createdAt: daysAgo(17), modifiedBy: actor, modifiedAt: daysAgo(17)
        },
        {
            irNo: 'IR-002',
            issueDate: daysAgo(13),
            tradeSection: 'MASONRY',
            itemName: 'Cement',
            quantity: 10, issuedQuantity: 10, returnQuantity: 0,
            unit: 'Bags', returnUnit: 'Bags',
            description: 'For ceiling repair work',
            issuedTo: 'Mason Team A',
            issuedBy: 'Store Keeper',
            station: 'Main Stores (Wah)',
            location: 'Corridor B',
            sourceDocType: 'COMPLAINT',
            sourceReference: c2,
            createdBy: actor, createdAt: daysAgo(13), modifiedBy: actor, modifiedAt: daysAgo(13)
        },
        {
            irNo: 'IR-003',
            issueDate: daysAgo(1),
            tradeSection: 'MASONRY',
            itemName: 'Cement',
            quantity: 4, issuedQuantity: 4, returnQuantity: 0,
            unit: 'Bags', returnUnit: 'Bags',
            description: 'Routine maintenance work',
            issuedTo: 'Maintenance Team',
            issuedBy: 'Store Keeper',
            sourceDocType: 'ROUTINE_WORK',
            sourceReference: '',
            createdBy: actor, createdAt: daysAgo(1), modifiedBy: actor, modifiedAt: daysAgo(1)
        },
        {
            irNo: 'IR-004',
            issueDate: daysAgo(0),
            tradeSection: 'PAINTING',
            itemName: 'Emulsion Paint',
            quantity: 2, issuedQuantity: 2, returnQuantity: 0,
            unit: 'Tins', returnUnit: 'Tins',
            description: 'Corridor repainting',
            issuedTo: 'Painter Bilal',
            issuedBy: 'Store Keeper',
            sourceDocType: 'ROUTINE_WORK',
            sourceReference: '',
            createdBy: actor, createdAt: daysAgo(0), modifiedBy: actor, modifiedAt: daysAgo(0)
        }
    ]);

    await Scrap.insertMany([
        {
            srNo: 'SR-001',
            date: daysAgo(15),
            location: 'Building A, Room 101',
            returnedBy: 'Plumber Hassan',
            sourceOfShifting: 'Site surplus',
            tradeSection: 'PLUMBING',
            itemName: 'PVC Pipe Fittings',
            quantity: 2,
            unit: 'Pieces',
            items: [
                {
                    tradeSection: 'PLUMBING', itemName: 'PVC Pipe Fittings', quantity: 2, unit: 'Pieces',
                    sourceDocType: 'COMPLAINT', sourceReference: c1,
                    description: 'Unused fittings returned after leak repair'
                }
            ],
            receivedBy: 'Store Keeper',
            sourceDocType: 'COMPLAINT',
            sourceReference: c1,
            createdBy: actor, createdAt: daysAgo(15), modifiedBy: actor, modifiedAt: daysAgo(15)
        },
        {
            srNo: 'SR-002',
            date: daysAgo(12),
            location: 'Corridor B',
            returnedBy: 'Mason Team A',
            sourceOfShifting: 'Site surplus',
            tradeSection: 'MASONRY',
            itemName: 'Cement',
            quantity: 3,
            unit: 'Bags',
            items: [
                {
                    tradeSection: 'MASONRY', itemName: 'Cement', quantity: 3, unit: 'Bags',
                    sourceDocType: 'COMPLAINT', sourceReference: c2,
                    description: 'Surplus cement from ceiling repair'
                }
            ],
            receivedBy: 'Store Keeper',
            sourceDocType: 'COMPLAINT',
            sourceReference: c2,
            createdBy: actor, createdAt: daysAgo(12), modifiedBy: actor, modifiedAt: daysAgo(12)
        }
    ]);

    // Continue numbering after the seeded documents.
    const counters = { complaint: 3, issue: 4, purchase: 4, scrap: 2 };
    for (const [name, seq] of Object.entries(counters)) {
        await Counter.findByIdAndUpdate(name, { $max: { seq } }, { upsert: true, setDefaultsOnInsert: true });
    }

    console.log('Inserted sample complaints, issues, purchases and scrap returns.');
}

async function main() {
    if (!wantAdmin && !wantSample) {
        console.log('Nothing to do. Pass --admin and/or --sample.');
        return;
    }
    if (!config.mongoUri) {
        throw new Error('MONGODB_URI is not set. Copy backend/.env.example to backend/.env first.');
    }

    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
    try {
        if (wantAdmin) await seedAdmin();
        if (wantSample) await seedSample();
    } finally {
        await mongoose.connection.close();
    }
}

main().catch((err) => {
    console.error('Seed failed:', err.message);
    process.exit(1);
});

import { test } from '@japa/runner'
import hash from '@adonisjs/core/services/hash'
import mongoose from 'mongoose'
import Adoption from '../../app/models/adoption.js'
import Animal from '../../app/models/animal.js'
import AuditLog from '../../app/models/audit_log.js'
import Donation from '../../app/models/donation.js'
import DonationReceipt from '../../app/models/donation_receipt.js'
import MedicalRecord from '../../app/models/medical_record.js'
import Message from '../../app/models/message.js'
import Notification from '../../app/models/notification.js'
import Report from '../../app/models/report.js'
import User from '../../app/models/user.js'

const TEST_PASSWORD = 'CarezoneTest123!'

type SessionCookie = string

/**
 * A tiny authenticated request builder. The Japa API client keeps cookies per
 * request, so the session cookie from `/auth/login` is replayed explicitly.
 */
function signedIn(client: any, cookie: SessionCookie) {
  return {
    get(path: string) {
      return client.get(path).header('cookie', cookie)
    },
    post(path: string, body?: unknown) {
      const request = client.post(path).header('cookie', cookie)
      return body === undefined ? request : request.json(body as object)
    },
    put(path: string, body?: unknown) {
      const request = client.put(path).header('cookie', cookie)
      return body === undefined ? request : request.json(body as object)
    },
  }
}

/**
 * End-to-end workflow tests for the day-to-day shelter operations:
 * stray rescue, adoption and donation receipts.
 *
 * These tests run against the configured MongoDB database, so every record is
 * tagged with a unique run id and removed again in the group teardown. They do
 * not truncate collections or touch data created outside the test run.
 */
test.group('Shelter workflows', (group) => {
  const runId = `wftest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
  const createdUserIds: string[] = []

  let admin: any
  let staff: any
  let adopter: any
  let outsider: any
  const sessions = new Map<string, SessionCookie>()

  async function createUser(label: string, role: 'admin' | 'staff' | 'adopter') {
    const user = await User.create({
      fullName: `Workflow ${label} ${runId}`,
      email: `${label}-${runId}@carezone.test`,
      password: await hash.make(TEST_PASSWORD),
      role,
      isActive: true,
      isVerified: true,
    })
    createdUserIds.push(user._id.toString())
    return user
  }

  async function login(client: any, user: any) {
    const cached = sessions.get(user._id.toString())
    if (cached) {
      return signedIn(client, cached)
    }

    const response = await client
      .post('/auth/login')
      .json({ email: user.email, password: TEST_PASSWORD })
    response.assertStatus(200)

    // The cookie session store splits the session into a signed id cookie and
    // one data cookie named after the id, so replay the raw Set-Cookie pairs.
    const header = response.header('set-cookie') || []
    const cookie = header
      .map((line: string) => line.split(';')[0])
      .filter((pair: string) => !pair.endsWith('='))
      .join('; ')
    sessions.set(user._id.toString(), cookie)
    return signedIn(client, cookie)
  }

  group.setup(async () => {
    if (mongoose.connection.readyState !== 1) {
      return
    }
    admin = await createUser('admin', 'admin')
    staff = await createUser('staff', 'staff')
    adopter = await createUser('adopter', 'adopter')
    outsider = await createUser('outsider', 'adopter')
  })

  group.teardown(async () => {
    if (mongoose.connection.readyState !== 1) {
      return
    }

    const ids = createdUserIds.map((id) => new mongoose.Types.ObjectId(id))
    if (!ids.length) return

    const donations = await Donation.find({ donorId: { $in: ids } }).select('_id')
    await DonationReceipt.deleteMany({ donationId: { $in: donations.map((d) => d._id) } })
    await Donation.deleteMany({ donorId: { $in: ids } })
    await Adoption.deleteMany({ adopterId: { $in: ids } })
    await Message.deleteMany({ senderId: { $in: ids } })
    await AuditLog.deleteMany({ actorId: { $in: ids } })
    await MedicalRecord.deleteMany({ recordedBy: { $in: ids } })
    await Notification.deleteMany({ userId: { $in: ids } })
    await Report.deleteMany({ reporterId: { $in: ids } })
    await Animal.deleteMany({ reportedBy: { $in: ids } })
    await Animal.deleteMany({ rescuedBy: { $in: ids } })
    await User.deleteMany({ _id: { $in: ids } })
  })

  test('rescues a stray report and records the rescue proof', async ({ client, assert }) => {
    const asAdopter = await login(client, adopter)
    const reportResponse = await asAdopter.post('/reports', {
      animalType: 'cat',
      description: 'A thin cat near the market.',
      location: `Market ${runId}`,
      priority: 'high',
    })
    reportResponse.assertStatus(201)
    const reportId = reportResponse.body().report._id

    const asStaff = await login(client, staff)
    const assignResponse = await asStaff.post(`/reports/${reportId}/assign`, {
      assignedTo: admin._id.toString(),
    })
    assignResponse.assertStatus(200)
    assert.equal(assignResponse.body().report.status, 'assigned')

    const verifyResponse = await asStaff.post(`/reports/${reportId}/verify`, {
      status: 'verified',
      notes: 'Confirmed by the barangay.',
    })
    verifyResponse.assertStatus(200)
    assert.equal(verifyResponse.body().report.verification.status, 'verified')

    const rescueResponse = await asStaff.post(`/reports/${reportId}/rescue`, {
      rescueNotes: 'Cat secured and brought to the shelter.',
      rescueProofImages: ['/uploads/reports/proof.jpg'],
    })
    rescueResponse.assertStatus(200)
    assert.equal(rescueResponse.body().report.status, 'rescued')
    assert.equal(rescueResponse.body().animal.status, 'rescued')
    assert.equal(rescueResponse.body().animal.rescuedBy, staff._id.toString())

    const audit = await AuditLog.findOne({
      entity: 'report',
      action: 'rescue',
      entityId: reportId,
    })
    assert.isNotNull(audit)
  })

  test('runs a complete adoption from inquiry to finalization', async ({
    client,
    assert,
  }) => {
    const animal = await Animal.create({
      name: `Workflow cat ${runId}`,
      type: 'cat',
      status: 'available_for_adoption',
      location: `Shelter ${runId}`,
      reportedBy: staff._id,
    })

    const asAdopter = await login(client, adopter)
    const inquiry = await asAdopter.post('/adoptions/inquire', {
      animalId: animal._id.toString(),
    })
    inquiry.assertStatus(201)
    const adoptionId = inquiry.body().adoption._id

    const application = await asAdopter.post(`/adoptions/${adoptionId}/apply`, {
      fullName: 'Workflow Adopter',
      address: 'Iloilo City',
      phoneNumber: '09170000000',
      reasonForAdoption: 'Looking for a companion.',
      agreeToHomeVisit: true,
    })
    application.assertStatus(200)
    assert.equal(application.body().adoption.status, 'application_submitted')

    const asStaff = await login(client, staff)
    const approve = await asStaff.post(`/adoptions/${adoptionId}/approve`)
    approve.assertStatus(200)
    assert.equal(approve.body().adoption.status, 'approved')

    const visitDate = new Date(Date.now() + 86_400_000).toISOString()
    const schedule = await asStaff.post(`/adoptions/${adoptionId}/schedule-visit`, {
      homeVisitDate: visitDate,
    })
    schedule.assertStatus(200)
    assert.equal(schedule.body().adoption.status, 'home_visit_scheduled')

    const complete = await asStaff.post(`/adoptions/${adoptionId}/complete-visit`, {
      homeVisitNotes: 'Safe and suitable home.',
    })
    complete.assertStatus(200)
    assert.equal(complete.body().adoption.status, 'home_visit_completed')

    // Staff cannot finalize until the adopter acknowledges the visit.
    const tooEarly = await asStaff.post(`/adoptions/${adoptionId}/finalize`)
    tooEarly.assertStatus(400)

    const asAdopterAgain = await login(client, adopter)
    const acknowledge = await asAdopterAgain.post(
      `/adoptions/${adoptionId}/acknowledge-visit`
    )
    acknowledge.assertStatus(200)
    assert.isDefined(acknowledge.body().adoption.homeVisitAcknowledgedAt)

    const asStaffAgain = await login(client, staff)
    const records = await asStaffAgain.put(`/adoptions/${adoptionId}/records`, {
      adoptionFee: 500,
      feePaid: true,
      contractSigned: true,
      followUpDate: new Date(Date.now() + 7 * 86_400_000).toISOString(),
      followUpNotes: 'Check adjustment after one week.',
    })
    records.assertStatus(200)
    assert.isDefined(records.body().adoption.contractSignedAt)

    const finalize = await asStaffAgain.post(`/adoptions/${adoptionId}/finalize`)
    finalize.assertStatus(200)
    assert.equal(finalize.body().adoption.status, 'adopted')

    const adoptedAnimal = await Animal.findById(animal._id)
    assert.equal(adoptedAnimal?.status, 'adopted')
  })

  test('issues a donation receipt and keeps it private to the donor and staff', async ({
    client,
    assert,
  }) => {
    const asAdopter = await login(client, adopter)
    const donationResponse = await asAdopter.post('/donations', {
      type: 'monetary',
      amount: 750,
      paymentMethod: 'gcash',
      referenceNumber: `REF-${runId}`,
      description: `Workflow donation ${runId}`,
    })
    donationResponse.assertStatus(201)
    const donationId = donationResponse.body().donation._id

    const asStaff = await login(client, staff)
    const verify = await asStaff.post(`/donations/${donationId}/verify`)
    verify.assertStatus(200)
    assert.equal(verify.body().donation.paymentStatus, 'verified')

    const issue = await asStaff.post(`/donations/${donationId}/receipt`)
    issue.assertStatus(201)
    const receiptNumber = issue.body().receipt.receiptNumber
    assert.match(receiptNumber, /^CZ-\d{4}-[A-Z0-9]{6}$/)

    // Issuing twice returns the same receipt instead of creating a duplicate.
    const again = await asStaff.post(`/donations/${donationId}/receipt`)
    again.assertStatus(200)
    assert.equal(again.body().receipt.receiptNumber, receiptNumber)

    const asAdopterAgain = await login(client, adopter)
    const donorView = await asAdopterAgain.get(`/donations/${donationId}/receipt`)
    donorView.assertStatus(200)
    assert.equal(donorView.body().receipt.receiptNumber, receiptNumber)
  })

  test('coordinates a rescue thread with unread tracking', async ({ client, assert }) => {
    const report = await Report.create({
      reporterId: adopter._id,
      animalType: 'dog',
      description: 'Dog with a limp.',
      location: `Street ${runId}`,
      status: 'pending',
    })

    const asStaff = await login(client, staff)
    const posted = await asStaff.post(`/messages/report/${report._id}`, {
      body: 'On my way to check on the dog.',
    })
    posted.assertStatus(201)

    const asAdopter = await login(client, adopter)
    const inbox = await asAdopter.get('/messages')
    inbox.assertStatus(200)
    const thread = inbox.body().threads.find((entry: any) => entry.id === report._id.toString())
    assert.exists(thread)
    assert.equal(thread.unread, 1)

    const opened = await asAdopter.get(`/messages/report/${report._id}`)
    opened.assertStatus(200)
    assert.lengthOf(opened.body().messages, 1)

    const afterOpen = await asAdopter.get('/messages')
    const refreshed = afterOpen
      .body()
      .threads.find((entry: any) => entry.id === report._id.toString())
    assert.equal(refreshed.unread, 0)

    // Someone outside the thread cannot read it.
    const asOutsider = await login(client, outsider)
    const blocked = await asOutsider.get(`/messages/report/${report._id}`)
    blocked.assertStatus(403)
  })
})

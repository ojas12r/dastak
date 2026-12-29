// MongoDB: every case that was sent to a person, urgent ones first.
db.decisions.find(
  { sent_to_human: true },
  { _id: 0, customer: 1, action: 1, reason: 1, urgent: 1, settled: 1 }
).sort({ urgent: -1, at: 1 })

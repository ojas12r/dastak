"""Shows what is in both databases right now: python -m dastak.show

The SQL query for tomorrow's schedule, one document from MongoDB, and the query for cases sent to a person.
"""

import json

from . import book, log
from .config import tomorrow


def main() -> None:
    book.pool.open()
    print(f"\nPostgreSQL, queries/tomorrow.sql, for {tomorrow():%A %d %B %Y}\n")
    before = None
    for r in book.schedule_query():
        if r["technician"] != before:
            print(r["technician"])
            before = r["technician"]
        print(f"  {r['slot']}  {r['customer']:15} {r['appliance']:16} {r['status']:10} {r['reason']}")

    document = log.mongo.transcripts.find_one({"details.landmark": {"$ne": None}})
    print("\nMongoDB, one document from transcripts\n")
    print(json.dumps(document, ensure_ascii=False, indent=2, default=str))

    print("\nMongoDB, queries/sent_to_a_human.js, urgent first\n")
    for d in log.cases_for_a_human():
        print(f"  {'URGENT ' if d['urgent'] else '       '}{d['customer']:15} {d['reason']}")
    book.pool.close()


if __name__ == "__main__":
    main()

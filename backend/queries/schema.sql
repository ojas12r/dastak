-- PostgreSQL holds what must be true: who is booked, where, and with whom.

CREATE TABLE customers (
  id             serial PRIMARY KEY,
  name           text NOT NULL,
  name_hi        text NOT NULL,                    -- the first name as it is said in a Hindi call
  phone          text NOT NULL UNIQUE,
  language       text NOT NULL CHECK (language IN ('en', 'hi')),
  do_not_call_at timestamptz                       -- set once, checked before every call
);

CREATE TABLE technicians (
  id      serial PRIMARY KEY,
  name    text NOT NULL,
  name_hi text NOT NULL,
  skills  text[] NOT NULL                          -- the appliances they can repair
);

CREATE TABLE visits (
  id          serial PRIMARY KEY,
  customer_id int  NOT NULL REFERENCES customers,
  appliance   text NOT NULL,
  problem     text,
  landmark    text,
  status      text NOT NULL DEFAULT 'booked'
              CHECK (status IN ('booked', 'offered', 'confirmed', 'on_hold', 'cancelled'))
);

CREATE TABLE waiting_list (
  id          serial PRIMARY KEY,
  customer_id int    NOT NULL UNIQUE REFERENCES customers,
  appliance   text   NOT NULL,
  slots       text[] NOT NULL,                     -- the times that suit them tomorrow
  joined_at   timestamptz NOT NULL,
  visit_id    int REFERENCES visits                -- set while a slot is offered, or once it is theirs
);

CREATE TABLE calls (
  id         text PRIMARY KEY,                     -- also the LangGraph thread
  visit_id   int  NOT NULL REFERENCES visits,
  started_at timestamptz NOT NULL DEFAULT now(),
  ended_at   timestamptz,
  outcome    text
);

-- Everything a customer pressed or said, including nothing at all.
CREATE TABLE call_responses (
  call_id text NOT NULL REFERENCES calls,
  turn    int  NOT NULL,
  kind    text NOT NULL CHECK (kind IN ('key', 'speech', 'silence', 'no_answer')),
  value   text,
  at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (call_id, turn)                      -- saving the same reply twice changes nothing
);

CREATE TABLE schedule (
  visit_id      int  PRIMARY KEY REFERENCES visits, -- a visit has one place at most
  technician_id int  NOT NULL REFERENCES technicians,
  day           date NOT NULL,
  slot          text NOT NULL CHECK (slot IN ('09-11', '11-13', '14-16', '16-18')),
  reason        text NOT NULL,                      -- one line: why this visit is here
  CONSTRAINT one_visit_per_slot UNIQUE (technician_id, day, slot)
);

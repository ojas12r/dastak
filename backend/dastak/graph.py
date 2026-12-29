"""One phone call as a LangGraph graph: the calling, detail and decision agents, and two places where it waits.

`listen` waits for the customer and `ask_a_person` waits for our team. When a graph resumes, LangGraph runs the
waiting step again from its first line. So nothing is written before `interrupt()` in either of them.
"""

from langgraph.graph import END, START, StateGraph
from langgraph.types import interrupt

from . import book, log
from .agents import calling, decision, detail
from .state import Call


def listen(state: Call) -> dict:
    """Speaks the waiting lines, then waits for a reply. Saves the reply before anything is done with it."""
    said = interrupt({"waiting_for": "customer", "say": state["say"], "topic": state["topic"]})
    turn = sum(t["who"] == "customer" for t in state["turns"]) + 1
    book.save_response(state["call_id"], turn, said["kind"], said.get("value"))
    asked = " ".join(state["say"])
    turns = [] if said["kind"] == "no_answer" else [{"who": "agent", "text": asked}]
    turns.append({"who": "customer", "kind": said["kind"], "text": said.get("value") or ""})
    return {"said": said, "asked": asked, "turns": turns, "say": [], "reading": None}


def hang_up(state: Call) -> dict:
    """Says goodbye and closes the call."""
    book.end_call(state["call_id"], state["outcome"]["do"])
    last = " ".join(state["say"])
    return {"turns": [{"who": "agent", "text": last}] if last else [], "say": []}


def ask_a_person(state: Call) -> dict:
    """The human handoff. The case waits here until someone on the team settles it.

    An order that can't be carried out comes back here as a problem. It is not raised as an error, because
    LangGraph would then replay the same order the next time the case is opened.
    """
    order = interrupt({"waiting_for": "person", **state["human"]})
    problem = decision.settle(state["visit"]["id"], order)
    if problem:
        return {"human": {**state["human"], "problem": problem}}
    log.settle(call_id=state["call_id"], by=order.get("by", "The team"), how=order["do"])
    return {"human": None}


# Where to go next


def after_dial(state: Call) -> str:
    return END if state["outcome"] else "listen"


def after_listen(state: Call) -> str:
    """Keys at the menu go to the calling agent. Everything that was spoken goes to the detail agent."""
    return "menu" if state["topic"] == "menu" and state["said"]["kind"] != "speech" else "read_reply"


def after_menu(state: Call) -> str:
    if state.get("outcome"):
        return "decide"
    return "detail" if state["misses"] == 0 else "listen"


def after_reading(state: Call) -> str:
    if state.get("outcome"):
        return "decide"
    return "answer" if state["reading"] and state["reading"]["question"] else "detail"


def after_detail(state: Call) -> str:
    return "decide" if state.get("outcome") else "listen"


def after_decide(state: Call) -> str:
    return "hang_up" if state.get("outcome") else "listen"  # no outcome: the slot was just taken, so ask again


def after_hang_up(state: Call) -> str:
    return "ask_a_person" if state.get("human") else END


def after_person(state: Call) -> str:
    return "ask_a_person" if state.get("human") else END


def build(checkpointer=None):
    g = StateGraph(Call)
    g.add_node("dial", calling.dial)
    g.add_node("listen", listen)
    g.add_node("menu", calling.menu)
    g.add_node("read_reply", detail.read_reply)
    g.add_node("answer", detail.answer)
    g.add_node("detail", detail.detail)
    g.add_node("decide", decision.decide)
    g.add_node("hang_up", hang_up)
    g.add_node("ask_a_person", ask_a_person)

    g.add_edge(START, "dial")
    g.add_conditional_edges("dial", after_dial, ["listen", END])
    g.add_conditional_edges("listen", after_listen, ["menu", "read_reply"])
    g.add_conditional_edges("menu", after_menu, ["listen", "detail", "decide"])
    g.add_conditional_edges("read_reply", after_reading, ["answer", "detail", "decide"])
    g.add_edge("answer", "detail")
    g.add_conditional_edges("detail", after_detail, ["listen", "decide"])
    g.add_conditional_edges("decide", after_decide, ["hang_up", "listen"])
    g.add_conditional_edges("hang_up", after_hang_up, ["ask_a_person", END])
    g.add_conditional_edges("ask_a_person", after_person, ["ask_a_person", END])
    return g.compile(checkpointer=checkpointer)

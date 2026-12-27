# GKFEED

GKFEED is a personal feed reader where users collect sources and review new items.

## Language

**GKFEED MCP server**:
The access point through which **external agents** connect to GKFEED on a user's behalf.

**External agent**:
An assistant outside GKFEED that a user connects to the **GKFEED MCP server**.

**MCP access key**:
A named, revocable credential that grants an **external agent** access to one user's GKFEED account. The user selects **Read**, **Write**, and **Delete** independently and can set an expiration date.

**Read**:
Permission to view subscriptions and feed items.

**Write**:
Permission to add subscriptions individually or in a **subscription batch**.

**Delete**:
Permission to remove subscriptions or feed items.

**Subscription batch**:
A group of source URLs submitted together by an **external agent**. Each URL has its own outcome, so a failed subscription does not undo successful ones.

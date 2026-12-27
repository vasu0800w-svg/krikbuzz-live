# Walkthrough notes

## How a reconnecting fan gets missed balls

Every delivery is stored with a strictly increasing `seq`. The browser keeps the last `seq` it applied.

On reconnect the client opens `/ws?matchId=demo&since=<lastSeq>`. The hub:

1. Adds the socket to the match room in catch-up mode and buffers any live balls.
2. Reads every stored ball with `seq > since`, in order, and sends those first.
3. Flushes the buffer, dropping any `seq` already sent.
4. Switches the socket to live.

The client also ignores a `seq` it has already seen. HTTP catch-up uses the same rule: `GET /api/matches/:id/balls?since=<seq>` returns every ball after that sequence.

## How the AI is stopped from inventing stats

Ask the match computes a fact sheet from stored balls: score, overs, run rate, top scorer, top bowler, last ball. Deterministic answers are preferred. If a model is used, every number in the reply must already exist in the fact sheet. Questions the data cannot answer, such as weather, are refused.

Commentary is generated after the ball is broadcast, from that ball's fields only. The live feed never waits for the model.

Krikbuzz Help is a separate assistant. It answers product questions from an app guide and redirects score questions to Ask the match.

## How login and signup are stored

Fans create an account with email, password, and name. Passwords are hashed with scrypt. The server returns a JWT. When Firebase credentials are present, the user record is written to Firestore collections `users` and `userEmails`, then mirrored to the local database so later chat and prediction checks do not wait on the network. If Firestore is not configured, the same login screens use the local database.

## What breaks first at 100,000 fans

One Node process holding every socket breaks first: memory, the broadcast loop, and reconnect storms that all replay from SQLite. The next limits are a single simulator writer and one-process chat fan-out.

The scale path is: keep balls in durable storage, run more than one hub, fan out through Redis pub/sub, replay by indexed `seq`, generate commentary once per ball, and keep the model off the ball path.

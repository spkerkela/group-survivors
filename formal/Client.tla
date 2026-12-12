------------------------------ MODULE Client ------------------------------
EXTENDS Naturals, Sequences

CONSTANT Scenarios
VARIABLES scenario, position, state, flags
vars == <<scenario, position, state, flags>>

\* A normal join/start, then a finite ordered server-event suffix.
\* Mandatory frames establish the starting phase; extra frames may occur anywhere.
Script(s) == <<"joined", "frame", "beginMatch", "frame">> \o
             CASE s = "disconnect" -> <<"disconnect">>
               [] s = "gameOver" -> <<"endMatch", "gameOver">>
               [] s = "upgradeResume" -> <<"endMatch", "upgrade", "beginMatch">>
               [] s = "upgradeDisconnect" -> <<"endMatch", "upgrade", "disconnect">>
               [] s = "upgradeGameOver" -> <<"endMatch", "upgrade", "gameOver">>
Target(s) == CASE s \in {"disconnect", "upgradeDisconnect"} -> "Disconnected"
              [] s \in {"gameOver", "upgradeGameOver"} -> "Connected"
              [] s = "upgradeResume" -> "GameLoop"

Listeners(s) == CASE s = "Disconnected" -> {"joined"}
                 [] s = "Connected" -> {"disconnect", "beginMatch", "update"}
                 [] s = "GameLoop" -> {"update", "upgrade", "beginMatch", "gameOver", "disconnect"}
                 [] s = "Upgrade" -> {"beginMatch", "gameOver", "disconnect"}

\* A new wave can start before a frame has entered Upgrade.
OnEvent(event) ==
    IF event \notin Listeners(state) THEN flags
    ELSE IF state = "GameLoop" /\ event = "beginMatch" THEN flags \ {"upgrade"}
    ELSE flags \cup {event}

FrameState ==
    IF "disconnect" \in flags THEN "Disconnected"
    ELSE IF "gameOver" \in flags THEN "Connected"
    ELSE CASE state = "Disconnected" -> IF "joined" \in flags THEN "Connected" ELSE state
           [] state = "Connected" ->
                IF "beginMatch" \in flags \/ "update" \in flags THEN "GameLoop" ELSE state
           [] state = "GameLoop" -> IF "upgrade" \in flags THEN "Upgrade" ELSE state
           [] state = "Upgrade" -> IF "beginMatch" \in flags THEN "GameLoop" ELSE state
FrameFlags == IF FrameState # state THEN {} ELSE flags

Init == /\ scenario \in Scenarios /\ position = 1
        /\ state = "Disconnected" /\ flags = {}

Deliver == /\ position <= Len(Script(scenario))
           /\ LET event == Script(scenario)[position]
              IN IF event = "frame"
                 THEN /\ state' = FrameState /\ flags' = FrameFlags
                 ELSE /\ state' = state
                      /\ flags' = OnEvent(event)
           /\ position' = position + 1
           /\ UNCHANGED scenario

Frame == /\ state' = FrameState /\ flags' = FrameFlags
         /\ UNCHANGED <<scenario, position>>
Next == Deliver \/ Frame
Spec == Init /\ [][Next]_vars /\ WF_vars(Deliver) /\ WF_vars(Frame)

TypeOK == /\ scenario \in {"disconnect", "gameOver", "upgradeResume",
                            "upgradeDisconnect", "upgradeGameOver"}
          /\ position \in 1..(Len(Script(scenario)) + 1)
          /\ state \in {"Disconnected", "Connected", "GameLoop", "Upgrade"}
          /\ flags \subseteq Listeners(state)
\* After delivery stops, animation frames must eventually catch up and stay there.
Converges == (position > Len(Script(scenario))) ~> (state = Target(scenario) /\ FrameState = state)
=============================================================================

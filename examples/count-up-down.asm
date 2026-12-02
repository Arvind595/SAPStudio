; count-up-down.asm - count 0..255, then back down to 0, forever.
; Uses the carry flag (JC) to notice the wrap past 255
; and the zero flag (JZ) to notice reaching 0 on the way down.
        .profile ben-eater-sap1

up:     OUT
        ADD  one        ; A = A + 1, sets C when it wraps to 0
        JC   down
        JMP  up

down:   SUB  one        ; A = A - 1, sets Z when it reaches 0
        OUT
        JZ   up
        JMP  down

        ORG  15
one:    DB   1

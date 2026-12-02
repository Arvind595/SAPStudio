; count-by-three.asm - count up in threes forever (wraps at 255).
; Modern style: labels instead of hand-counted addresses.
        .profile ben-eater-sap1

        LDI  3
        STA  step       ; RAM[step] = 3
        LDI  0          ; start from zero
loop:   ADD  step       ; A = A + 3
        OUT
        JMP  loop

        ORG  15
step:   DB   0          ; filled in by STA at run time

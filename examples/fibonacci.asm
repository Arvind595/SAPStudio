; fibonacci.asm - show 0 1 1 2 3 5 8 13 21 34 55 89 144, then start over.
; The next sum (144 + 233) overflows 8 bits, which sets the carry flag and restarts.
; Uses all 16 bytes of RAM: 13 bytes of code and 3 variables.
        .profile ben-eater-sap1

start:  LDI  1
        STA  y          ; y = 1
        LDI  0          ; x = 0 (kept in A)
loop:   OUT             ; show x
        ADD  y          ; z = x + y   (sets C on overflow)
        STA  z
        LDA  y          ; x = y
        STA  x
        LDA  z          ; y = z
        STA  y
        LDA  x          ; A = x for the next round
        JC   start      ; past 255: start over
        JMP  loop

x:      DB   0
y:      DB   0
z:      DB   0

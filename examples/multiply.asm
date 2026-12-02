; multiply.asm - product = x * y by repeated addition, then show it and halt.
; Same algorithm as the multiply program in Ben Eater's conditional-jump video.
; Change x and y at the bottom to multiply other numbers (result must fit in 8 bits).
        .profile ben-eater-sap1

top:    LDA  x          ; x = x - 1
        SUB  one
        JC   continue   ; carry set means x was >= 1: keep adding
        LDA  product    ; done: show the product
        OUT
        HLT

continue:
        STA  x
        LDA  product    ; product = product + y
        ADD  y
        STA  product
        JMP  top

        ORG  12
one:     DB  1
product: DB  0
x:       DB  3
y:       DB  29

; add.asm - the first program from Ben Eater's series, written the same way:
; every line starts with the RAM address it goes into.
; Adds 28 + 14 and shows 42 on the output display.

0: LDA 14       ; A = RAM[14]
1: ADD 15       ; A = A + RAM[15]
2: OUT          ; show A
3: HLT          ; stop the clock

14: 28
15: 14

; count-noflags.asm - counts up forever on the build from before the flags register.
; The .profile line tells SAPStudio which machine this program targets.
        .profile ben-eater-sap1-noflags

        LDI  1
        STA  15
        LDI  0
loop:   OUT
        ADD  15
        JMP  loop

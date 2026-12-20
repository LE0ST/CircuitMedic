# Ideal unity Sallen-Key
R1 VIN–A and R2 A–B are 10 kΩ. C1 A–VOUT and C2 B–GND are 10 nF. B and VOUT are distinct, equal-voltage nodes. Follower senses B and drives VOUT.
(B-A)/R2+s C2 B=0. (A-VIN)/R1+(A-B)/R2+s C1(A-VOUT)=0.
D=1+s C2(R1+R2)+s² R1 R2 C1 C2. VOUT/VIN=1/D. A/VIN=(1+s R2 C2)/D.
PHY-01..05 f0=5000/π Hz, Q=.5, DC=1, |H(f0)|=.5, half-power=f0 sqrt(sqrt(2)-1). Frequency tolerance .001 Hz, Q 1e-12.
PHY-06..09 on 200 log frequencies 10 Hz–100 kHz. Complex max error <1e-10 H1/H2 output and H0/H2 A nominal. H1/H2 A separation >.25 at f0. Nodal agreement <1e-9. PHY-10 reject nonphysical components.
Output swap symmetry survives exchangeable resistor distributions. A cancellation needs equal capacitors and can fail under independent tolerances. H4 VOUT at 5 kHz, sigma .03 V gives 6.9788% negative estimates.

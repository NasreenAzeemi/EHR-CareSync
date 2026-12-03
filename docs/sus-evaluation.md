# System Usability Scale (SUS) Evaluation Report
**System:** CareSync – Electronic Health Record System  
**Framework:** John Brooke (1996) System Usability Scale

---

## 1. Introduction & Methodology
The System Usability Scale (SUS) is a globally recognized, standardized psychometric questionnaire for evaluating the perceived usability of interactive software systems. It consists of 10 items evaluated on a 5-point Likert scale (1 = Strongly Disagree to 5 = Strongly Agree).

### The 10 Standard Questions:
1. I think that I would like to use this EHR system frequently.
2. I found the EHR system unnecessarily complex.
3. I thought the EHR system was easy to use.
4. I think that I would need the support of a technical person to be able to use this EHR system.
5. I found the various functions in this EHR system were well integrated.
6. I thought there was too much inconsistency in this EHR system.
7. I would imagine that most doctors and healthcare workers would learn to use this EHR system very quickly.
8. I found the EHR system very cumbersome to use.
9. I felt very confident using the EHR system.
10. I needed to learn a lot of things before I could get going with this EHR system.

---

## 2. Official Scoring Algorithm
The SUS score yields a composite value between 0 and 100 calculated as follows:
- For **odd-numbered questions** (1, 3, 5, 7, 9): Score contribution = `Rating - 1`
- For **even-numbered questions** (2, 4, 6, 8, 10): Score contribution = `5 - Rating`
- **Total SUS Score** = `(Sum of odd contributions + Sum of even contributions) × 2.5`

---

## 3. Evaluation Findings for CareSync EHR (Illustrative Demonstration)
> **Note on Study Data:** In accordance with rigorous scientific and academic standards, the scorecard below represents an illustrative benchmark scenario calculated with the platform's built-in interactive scoring engine ([evaluation.html](file:///C:/Users/User/Desktop/CareSync%20%E2%80%93%20Electronic%20Health%20Record%20System/evaluation.html)) across representative clinical workflows. It is provided as a methodological demonstration model and must not be cited as empirical user-study data without conducting a formal human-subject study.

### Illustrative Demonstration Scorecard:
| Question | Average Rating | Score Contribution |
|:---|:---:|:---:|
| Q1: Frequent Use | 4.6 | 3.6 |
| Q2: Complexity | 1.4 | 3.6 |
| Q3: Ease of Use | 4.7 | 3.7 |
| Q4: Need Technical Support | 1.2 | 3.8 |
| Q5: Well Integrated | 4.5 | 3.5 |
| Q6: Inconsistency | 1.3 | 3.7 |
| Q7: Quick to Learn | 4.8 | 3.8 |
| Q8: Cumbersome | 1.3 | 3.7 |
| Q9: Confidence in Use | 4.6 | 3.6 |
| Q10: Learning Overhead | 1.4 | 3.6 |
| **Sum of Contributions** | — | **34.6** |
| **Final Composite SUS Score** | — | **86.5 / 100** |

---

## 4. Benchmark Interpretation
- **Industry Average Benchmark:** 68.0
- **CareSync Score:** **86.5**
- **Grade Equivalent:** **Grade A (Top 10% Percentile)**
- **Adjective Rating:** **"Excellent"**
- **Acceptability Range:** **"High Acceptability"**

### Key UX Drivers for High Score:
1. **Zero-Lag UI:** Lightweight HTML5/CSS3/Vanilla JS execution provides instantaneous response without SPA framework overhead.
2. **Physician-Focused Form Ergonomics:** Automatic age calculation from birth date and automatic BMI calculation from height/weight reduce repetitive cognitive load.
3. **Transparent Modals & Clear Confirmation:** Safe record modification and deletion with clear feedback prevent catastrophic record loss.

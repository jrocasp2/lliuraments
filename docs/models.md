# Banc de proves de models

Data de la prova: 21/12/2026

Es mesuren els tokens per segon, que inclouen el temps d'espera, i els encerts sobre tres preguntes.

| Model | On s'executa | Tokens per segon | Encerts |
| --- | --- | --- | --- |
| active-model | servidor del curs | 57.5 | 3/3 |
| deepseek-flash | servidor del curs | 128.5 | 3/3 |
| LiquidAI/LFM3-1.7B-GGUF | el meu ordinador | 25 | 3/3 |

## Conclusió
Les preguntes son:
a. "What is 17 times 23? Answer with the number only."
b. "A class has 28 students. Three quarters of them handed in the assignment, and 5 of those were late. How many handed it in on time? Answer with the number only."
c. "If March 14 is a Friday, what day of the week is March 31 of the same year? Answer with the day only."
Per tant, per preguntes senzilles, sembla que el model local es suficient.


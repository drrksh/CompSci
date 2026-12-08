# Hurdle

A learning and problem-solving platform for C programming and data structures. Read a chapter, write the code, and submit it to a judge that runs in your browser.

## Two tracks

| Track | Chapters | Problems | Review cards |
|---|---|---|---|
| C programming | 17 | 243 | 80 |
| Data structures and algorithms | 12 | 154 | 115 |

- **C programming**: the program skeleton, types, input and output, control flow, functions, arrays, strings, pointers, structs, memory, linked lists, debugging and common problem patterns.
- **Data structures and algorithms**: recursion, complexity, abstract data types, binary search trees, AVL and other balanced trees, graphs (BFS, DFS, Dijkstra, Bellman-Ford, Floyd-Warshall, Prim, Kruskal, topological order, strongly connected components, bridges), sorting, heaps, hashing and tries. The chapters include hands-on diagrams: a call-stack explorer, a guess-the-growth step counter, stack, queue and bracket-checker playgrounds, a tree builder with step-by-step walks and searches, a rotation lab, a graph that syncs its matrix, lists and edge list, a graph algorithm stepper, topological order, a sort stepper, a heap, a hash table and a trie builder.

## What you can do

- **Learn**: chapters with numbered rules, code templates, traced examples and self-check questions. Highlight any text; highlights collect on the track page.
- **Problems**: 397 problems with hidden tests, filterable by track, topic, level and status. Most give you a function to write while `main` stays hidden. Harder ones include large tests that only an efficient algorithm passes in time.
- **Timed sets**: 32 mixed sets with a clock you choose.
- **Review**: spaced repetition for every card and recall question. Items come back after 1, 3, 7, 16 and 35 days, mixed across topics; missed items return the same day. Confidence ratings track how often "sure" answers are right.
- **Playground**: run any C program with the same checks as the judge.
- **Workspace**: problems and the playground fill the screen. Drag the bars between the statement, the editor and the console to resize them (arrow keys work too, double-click resets); the sizes are remembered.
- **Light and dark themes**: the button at the top right switches between them. The first visit follows your system setting. Dark mode keeps the navy and yellow identity, and every text colour meets WCAG AA contrast.

## How the DSA track teaches

Every DSA topic chapter runs one learning cycle, built on methods with strong research support:

1. **Predict**: three questions before reading (pretesting).
2. **Read and trace**: the chapter and its hands-on diagrams.
3. **Recall**: a retrieval check with a confidence rating for each answer.
4. **Build**: a worked example with self-explanation prompts, a Parsons problem (rebuild code from shuffled lines), then a faded example (fill in the gaps).
5. **Solve**: a ladder of judged problems from easy to hard.
6. **Review**: the chapter's cards and questions enter spaced review.

A chapter counts as mastered when it is read, the recall check reaches 80%, both build exercises are solved, two ladder problems are Accepted, and 80% of its review items have been recalled on two separate days. The track page shows every chapter's progress and recommends the next step. The last chapter, Study method and plan, explains the evidence behind each step.

## How the judge works

`cinterp.js` is a C interpreter that runs inside a web worker (`worker.js`). It reports NULL pointer use, out-of-bounds indexes, uninitialised values, use after free, double free and memory leaks, with the line number. Nothing is uploaded, and progress is stored in the browser's `localStorage`.

## Run it locally

The site is static. Serve the folder with any web server so the worker can load, for example:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Files

| Path | Contents |
|---|---|
| `index.html` | Page shell, header and footer |
| `assets/app.css` | Styles |
| `assets/app.js` | Routing and every view: tracks, chapters, problems, judge, timed sets, flashcards, playground |
| `assets/widgets.js` | Interactive diagrams for the data structures chapters |
| `assets/data.js` | Chapters, problems with tests, flashcards and timed sets |
| `assets/tests-large.js` | The large hidden tests, loaded the first time a submission needs them |
| `worker.js`, `cinterp.js` | The in-browser C runner |

## Licence

MIT. See `LICENSE`.

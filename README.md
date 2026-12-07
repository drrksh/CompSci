# Hurdle

A learning and problem-solving platform for C programming and data structures. Read a chapter, write the code, and submit it to a judge that runs in your browser.

## Two tracks

| Track | Chapters | Problems | Flashcards |
|---|---|---|---|
| C programming | 17 | 243 | 80 |
| Data structures and algorithms | 12 | 154 | 35 |

- **C programming**: the program skeleton, types, input and output, control flow, functions, arrays, strings, pointers, structs, memory, linked lists, debugging and common problem patterns.
- **Data structures and algorithms**: recursion, complexity, abstract data types, binary search trees, AVL and other balanced trees, graphs (BFS, DFS, Dijkstra, Bellman-Ford, Floyd-Warshall, Prim, Kruskal, topological order, strongly connected components, bridges), sorting, heaps, hashing and tries. The chapters include hands-on diagrams: a call-stack explorer, a guess-the-growth step counter, stack, queue and bracket-checker playgrounds, a tree builder with step-by-step walks and searches, a rotation lab, a graph that syncs its matrix, lists and edge list, a graph algorithm stepper, topological order, a sort stepper, a heap, a hash table and a trie builder.

## What you can do

- **Learn**: chapters with numbered rules, code templates, traced examples and self-check questions. Highlight any text; highlights collect on the track page.
- **Problems**: 397 problems with hidden tests, filterable by track, topic, level and status. Most give you a function to write while `main` stays hidden. Harder ones include large tests that only an efficient algorithm passes in time.
- **Timed sets**: 32 mixed sets with a clock you choose.
- **Flashcards**: cards you know drop out; the rest come back.
- **Playground**: run any C program with the same checks as the judge.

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

# What changed

Newest first. The numbers in brackets are the items of the handoff list of 29 December 2026.

## 63.5

- A new round given by its width changes evenly where the angle between the faces changes along the edge. Older files keep their shape.
- “Fill the matching holes” also works when the first part was put in by words, as an agent does it (`addMate`).

## 63.4

- Drawing: “Counted on, to the right” turns the whole row of angles round again, also those added later, and a row of angles moves together. Since 62 a later one was not taken for part of the row.
- Library: a hole that is also sunk in on the far side is refused in plain words, with what to do.

## 63.3

- iPhone: the bar of what is chosen (Mate, Hide, Transparent, Isolate …) goes along with the finger. The change in 63 was not enough; the app now moves it by itself and does not rely on the browser.

## 63.2

- Drawing: a note of a hole that the app put beside the part stays beside it when the part grows. It lay on the outline after a change of size. A note placed by hand stays where it was put.

## 63.1

- iPhone, sketch: the boxes for a diameter, a length and a radius bring up a pad with numbers only. The new key “abc” beside them changes to the whole keyboard, for 1/2 or a variable.
- Phone, sketch: Smart Dimension stays in the row of tools, next to Select, whichever tool is chosen.

## 63

- iPhone: the bar of the chosen part (Mate, Hide, Transparent …) can be pushed sideways to reach the buttons behind the edge.
- Sizes read what an iPhone writes by itself or what is copied from a PDF: a long dash as a minus, curly inch and foot marks, × and ÷, ½, and `2' 6 1/2"`. In the box they turn into the plain signs while you type. Names and notes keep theirs.
- A size or the name of a variable no longer starts with a capital by itself in the boxes where that still happened. A decimal comma is read as a point in every number box; some read only what stood before it.
- Compare: “a file” in the list did not open the files on an iPhone. Now a small window with a button does.
- The model can be turned from the very edge of the screen without the browser going back a page.
- A change made in the moment the app is left is kept, also when the phone ends the page before the saving is done.
- When a new version comes in while Part Studio is open, the open page goes on with its own files until it is closed. Before, tools opened after that came from the new version and could fail. An app on the Home Screen that stays open for days asks for a new version when it is looked at again.
- Saved STL and CSV files tell Safari what they are, so that it has no reason to add another ending to the name.
- The PNG of a drawing: letters stand as far apart as they should, also in Safari's engine.
- Fillet with an end radius: the radius now changes evenly from one end to the other. Before, it changed in a soft S: from 12 to 7 over 50 mm it was 0.27 mm too large at a quarter of the way. New ones are even to less than 0.01 mm, measured on the solid. The panel has a choice, It changes: Evenly, or Softly at both ends. Rounds in older files keep their shape and can be switched there. Where the edge runs on smoothly into edges that were not picked, those no longer swing past the two radii: they keep the end radius, or go back evenly to the next picked edge.
- STEP files are written in the unit of the project, so a part drawn in inches opens in inches elsewhere. The Export menu also has the same file in millimetres then. What goes to Machining Studio stays in millimetres, as agreed.
- A hole, or anything else on a flat face, whose face disappears because the step that made it was deleted: it goes to the next face as before, but now says so, with how far it moved and that its bottom moved along. Repair keeps the new face or lets you pick another one. Nothing is said for a hole right through.
- The Repair button no longer disappears from the panel of a step after the model is rebuilt.
- The copy of a step is switched off in every configuration in which the step itself is off.
- Subassemblies: when a part inside one changes its size, the others inside it follow their mates at once. Before, they stayed where they were until the subassembly was opened, and the whole assembly showed and saved them in the wrong place. Copies in every hole inside a subassembly follow the holes too.
- Drawings and files of the assembly: a part that was changed in the Part tab is followed by its mates also when you go straight to Drawing or Export. Before, that took a look at the Assembly tab in between.
- Drawing of another configuration of the assembly: its parts stand where their mates put them today, not where they stood when that configuration was last open.
- A shared variable with a new name is renamed in the mates inside subassemblies as well, and deleting one names the assembly when a mate in there uses it.
- Deleting a part takes its mates, patterns and cuts along in every assembly and subassembly.
- Undo: with a step chosen in the tree, changes in the assembly or in the variables were put together into one step to undo. Each is one by itself now.
- Library: an edge with a radius of its own keeps it, a thread cut into a post or a hole is cut (with its clearance), and a step that leans on its face still leans. A round at the foot of a piece, where it meets the part, is refused with a reason: on its own the piece would be rounded the wrong way there. Pieces saved before stay as they are; save them again to get these right.
- Phone, sketch: while an outline is drawn, “Arc next” and “Line next” change between lines and arcs in one tap. It took two, by way of all tools.
- Phone, sketch: after Undo in an outline the boxes for length and angle kept the numbers of the line that was taken back, and the next tap on the drawing used them instead of the spot that was tapped. They are empty now. A tap too close to the last point did nothing and said nothing; it now says so.
- A corner or an edge behind a thin wall is no longer taken instead of the one in sight. On a box with a 2 mm wall a tap near the outer corner could take the inner one, and the lid was mated 2 mm beside its place.
- Shell stands on the bar that comes up when a flat face is tapped. The tapped face is the open one.
- A size can be typed with a name: L = 80 in the box of a size makes the variable L of this part, and the size follows it.
- Variables: Enter goes on from the name to the value. On a phone the tab opens at the variables, not at the configurations.
- Phone, drawing: a tapped size has “New size”. It changes the part, without the menu under a long press. “Change” opens the look and the tolerance as before.
- Phone: the panel of a new extrude opens where the way and the depth are. Add and Cut stand above.
- Phone: the list of steps opens at the newest step, and “+ Add” stays in sight while it is rolled.
- Phone, Check: “Print check” and “Mass properties” stand at the top and go there in one tap.
- Save for printing: the Save button stays in sight, and the size of a 3MF file is right. It named a quarter of it.
- The number of a size on the model steps aside of the dot of another hole, which lay on top of it.
- Phone, rounding several edges: the card that comes up at the number of an edge can also leave that edge out.
- Phone: with a section on, going to another screen with the panel open left nothing of the model to see. The panel makes room now, and when it is opened the section bar is one line high.
- Phone: the picture of a hole in its panel is lower, so that the kind of hole is nearer.
- A PDF, DXF or picture of a drawing in a project without a name is called after the part, not “Untitled”.

## 62.1

- iPhone: a list in a panel, such as “Weight pulls” in the motion study, opened again right after something was chosen from it, and only a tap elsewhere closed it. It now closes and stays closed, in every panel.

## 62

- Fillet: the edges beside a boss can be rounded where the boss goes on past the ledge it stands on. That was refused, and the boss had to be made in two steps.
- Fillet: a round that was refused (too large, say) left marks in the solid before it, and after that even a size that fits could be refused until the page was loaded again. It no longer does.
- Fillet: where two walls lean differently, the edge between them can be rounded after the upright corners were. That was refused.
- Fillet: upright corners first and the top edge in a second step, with the same radius on leaning sides, now gives true balls at the corners, as in one step, and is several times as quick. Both steps stay in the tree and can be changed one by one. In an older file with two such steps the corners change by a hair (the volume of one test part by 1 in 1 000 000).
- Fillet: where edges that run into the round of an earlier step are still refused, the message says to pick them together in one step.
- Shell: a block with leaning sides and corner rounds that change their radius is hollowed in about half the time, and its top or another flat wall can be thicker than the rest. That was refused.
- “All vertical edges” finds the upright edges of a part with draft (sides that lean by up to 20°) where no edge stands quite upright. Before it found nothing. A part that has edges standing upright keeps exactly those.
- A STEP file drawn in inches opens in inches when it begins a project. Put into a project that has parts already, it takes the unit of that project. Files opened earlier stay as they are.
- Sweep, Coil (spring): two new ways to give the pitch. “Turns, changing pitch”: at the start, in the middle and at the end, with closed turns at each end if wanted. “A table of turns and pitch”: one row for each turn where the pitch is given, evenly from one row to the next. Weight, unit change, left-hand, widening coils and the strength of a spring that follows a face work with them.
- Coil: the model shows only those sizes the coil is given by. With turns and pitch it also showed a height that did nothing.
- While mating, measuring or lining up, a face that is covered can be taken from a list. The panel says “4 more under that spot…” after a tap; a right-click, or a long press on the phone, opens the same list at the pointer. Pointing at a line of it lights that face up. The small cube beside a part makes it see-through until the panel is closed, and taps go through it.
- A narrow ring or the wall of a small hole can be picked from far away: its middle takes the face, its rim the edge. Before, the edge always won. The light under the pointer shows the same choice before the click.
- Where a panel asks for a face, only faces light up, also close to an edge. Plain boxes did not light up at all in an assembly.
- A new hole begins as the last one of this session: kind, size, thread and depth, not the place. A part in another unit gets the same size in its own unit.
- “Add holes by clicking” stands at the top of the hole panel.
- New sheets of a project take the paper of the sheet that is open: the same family (A4, A3 … or ANSI A, B …), the letters round the border, upright or a size of your own. “Auto” still picks the size, from that family. A size chosen by hand on the sheet of a part goes on to the next part.
- The panel of a gear says how far apart its shaft and that of its partner stand, exactly, with the profile shifts of both. The partner is a gear of the project that fits, or typed. “Keep as a variable” makes it a shared variable that a mate or any size can use. In a formula: gearDist(module, teeth, teeth, shift, shift, pressure angle, helix angle).
- A gear mate says how far apart its two shafts ought to stand, and by how much they miss it.
- Slanting teeth with a profile shift were a few hundredths of a millimetre too thick, so that such a pair pressed into each other at its right distance.
- View from below: “Bottom” on the cube stands upright, X goes to the right and the front edge is on top, as on a drawing. It stood on its head.
- Look it over names a thin line that runs through a number of another size. Auto dimension lets such a number step aside where there is room.
- Motion study: where a shaft runs in a ball bearing that can turn freely itself, the forces in the joints were some percent off, and the study said that they do not add up. The motor pushed back on the ring of the bearing. Now it pushes back on the part that holds the bearing. The warning, where it still comes, says what to do.
- The hole panel lists where its holes are, right under “Add holes by clicking”: X and Y of each in boxes of their own, with Tab from one to the next, and ✕ to take one out. Before, the first stood far down and the others in one line of text.
- A hole put down by clicking that is made a counterbore or a countersink takes the screw that fits it, M6 for Ø6. Before, it got a counterbore hardly wider than the hole.
- “A sheet for every part” leaves out standard parts, such as screws and bearings. “+ Sheet of …” still makes one for them.
- A part that is made from another part: when a step of that other part failed, or a build was stopped half way, the other part could break for good until the page was loaded again (“The geometry engine could not build this step … Invalid shape”), although nothing was wrong with it. This also happened by itself now and then when such a file was opened. It no longer does.
- Drawing: when a change put several edges on one line for a while, such as a plate that is made narrow and then wide again, some sizes went on with another edge and showed a wrong number without a word. Every size now remembers which corner it was put on. Sizes that had lost their point come back when the part looks as it did before.
- The roll-back bar stays between the same two steps when a step above it is deleted, copied or moved past it. Before, it slid on by one step.
- Deleting a step also names the steps that sit on its faces and edges, with “Delete them all”. Before, only steps that name it were listed, and the others were left behind with a fault.
- When a step is moved in the tree behind one that sits on it, this is said at once.
- A face that later steps cut into pieces still carries them: sketches and holes on it stay where they are, as long as all its pieces lie in one plane. Before, they all failed.
- A variable that is deleted with “Put its value in its place”: when another configuration has a value of its own for it, this is said. Before, that configuration changed without a word.
- A pattern of a step that fails or waits, and a step made from a sketch that lost its place, name that step or sketch. Before, the pattern said “change nothing on the solid”, and the step asked for a new face although it has none. A cut or round whose base is switched off waits for it, as the others do.
- Long parts build much quicker. A gearbox housing of 41 steps takes about a quarter of the time it took, other long parts between a third and two thirds. What is known of a face (area, volume below it, its box, whether it is sound) is kept while the face stays as it is, instead of being worked out again after every step. The shapes, messages and picks are the same as before.
- Changing the last step of such a part is there in a second or two. Before, the whole part was weighed once more each time.
- The exact surface area and the centre of mass of a part with slow faces come a moment after the part itself. Until then the area says “about”.
- A change made while the part is still being built no longer waits for the older build to end. That one is given up between two steps, and what it has built stays.

## 61

- Send to Machining Studio: the window asks what the part is machined from. Besides plain stock it offers the other configurations of the part, such as Casting, and the other parts of the project, and sends both shapes with one press. They must be drawn in the same place.
- The bottom of a port for a tube fitting is told as it is drawn: flat, where nobody asked for more. It was told as a drill point.
- Tolerance frames: two signs behind one value, such as Ⓜ Ⓕ or Ⓕ Ⓣ. Only one could be chosen.
- Tolerance frames: the most that a zone may grow to, in a box of its own (Ø0.045 MAX).
- The sign for statistical tolerances, ST in its six-sided frame, in a frame and behind a size.
- A datum can hang under a tolerance frame and goes along with it: point it at the frame.
- Datum targets: the circle in two halves with its name (J1, J2) and the size of the spot. In the card of a datum, type a target number.
- A flatness that holds for every spot of a size (0.01 / Ø25) can be typed. It was refused as “not a number”.
- A profile frame kept no Ⓜ behind its datum when its sign was chosen last. It stays now.
- A tolerance frame under a size covered the counterbore or the depth written below that size. It stands below it now.
- A second frame with the same sign (two flatness frames) was drawn as one frame with two lines. It is a frame of its own now, and a frame with two lines keeps them when another one follows below.
- On a drawing in inches, a nought in a tolerance reads +.003 / -.000, with its sign and all places. In millimetres it stays a plain 0.
- Look it over: a datum that stands on another sheet of the same model counts. It was called missing, and “not used” there.
- The line from a frame to the part begins at its first line, also when that is shorter than the ones below.
- The picture that `view()` makes could cut off a corner of a part with many triangles: every point is looked at now.
- Notes that begin with a heading of their own, such as “NOTES (UNLESS OTHERWISE SPECIFIED)”, no longer read “NOTES: NOTES”.
- Words below a frame can have several lines, and step aside for a datum that hangs there. The signs for a cone (⌲) and a slope (⌳) are among the signs to put in.
- Changing the letter of a datum also changes it in the third line of a frame and in a pair such as E-F.
- The words “Rebuilding…” in the status line stayed for ever when somebody went to the drawing while the part was being built.
- Bevel gears are built again. Since version 60 a part with a bevel gear hung while it was being built, without an end and without a word, also inside a bigger machine.
- Overlap check of a big machine: all neighbours are first compared by the shapes that are on the screen already. Solids are only built for pairs that run into each other there, so an opened machine no longer builds every part before the first answer. What is found is listed at once, under “Found so far”, and the list can be tapped while the check goes on.
- A shell of a part with a rounded bottom edge works in small sizes and in inches. Before, the whole part was gone, with words from the engine.
- Round parts of several metres open quickly. A ball of 4 m had half a million triangles and took two gigabytes, and one of 20 m could end the page. Up to half a metre nothing changes.
- Sketch: in an outline of 20 m an angle that was typed was refused although it fits. In one of 0.05 mm two sizes that contradict each other went unnoticed. Both are right now.
- Sketch: when sizes become many times larger or smaller than what was drawn, a hole stays on its side of an edge. Before, it could land outside the plate without a word.
- A machine with levers follows the mouse: a part that hangs on two joints, such as a grip on a lever, no longer stands still when it is pulled quickly or along the lever.
- A rib between two typed points has “Other way”: it grows up to a ceiling, not only down.
- Stress check: where two supports meet on an edge, each carries only what it can push against. Before, a face that may slide seemed to carry some of the force along itself, and the true one showed a few percent too little.
- A rolled cone goes round by 360° in its flat pattern, not by 345°.
- A ready-made set of gears is put down clear of everything that already stands in the assembly.
- By commands: a material without a known density is named in the answer, with names that fit; a plane that leans by `rx` or `ry` is refused with the right name; a wall of another thickness may be given as `t` or `v`.
- Auto dimension sets out the sizes beside a view as a whole: the shortest next to the part, rows 7 mm apart, and two in one row only where neither their arrows nor their numbers meet. A number that has no room between its arrows goes to the side where fewer lines run through it. It steps over the sizes you placed yourself.
- Auto dimension takes a larger sheet where many small sizes crowd and the larger sheet gives a larger scale, and says so. It tries one size up, and two only where it is very crowded. It never does this when you chose the sheet or the scale, or placed a view or a size yourself. One Undo takes it back.
- Auto dimension: slots and teeth that come back round a middle are given once with their number, such as 8× 7.62 wide and 8× 3.64 deep. Before, slots at 45° were placed by their corner points, and the same sizes stood on two views.
- Auto dimension: places that come back in equal steps are given by the first one and the step, such as 5× 165.1. A long housing with six stations no longer carries thirty places, and its groups of equal holes have theirs.
- Auto dimension: holes beside the axis of a turned part are placed, a taper that begins inside says how long it is instead of a depth or FAR SIDE, the lands and grooves of a piston have their Ø, and a keyway in a bore gets its width. Small holes keep their note at a small scale.
- Draft on an extrude now also works for an ellipse and for any closed smooth curve, in and out, with holes in it, and as a cut. Before it always said that the draft was too steep. An outline with corners between curves says plainly what to do instead.
- Parts in inches: a round is now made as closely as in a part in mm. Before, several rounds that meet could leave fine gaps in the skin, and the app then went on calculating without an end.
## 60.1

- Bevel gears build again. In version 60 a part with a bevel gear kept calculating without an end.

## 60

- Send to Machining Studio: a thread on a shaft is told from its free end now, however it was drawn, as a lathe begins there. Where plain shaft is left before it, this is said.
- A thread that was cut into a bore with the Thread tool goes across as the hole it is: its mouth, its depth and how far down the thread goes. Before, the hole could begin at the bottom or point the wrong way, and a drilled hole with such a thread came twice.
- A port for a tube fitting, and a hole that ends level with a face or a corner, go across as blind holes. They were sent as holes right through the part.
- A thread up to a shoulder no longer leaves a narrow groove at the shoulder: it is led in at 45° only where its end stands free. A chamfer that the shaft had already stays, from whichever end the thread is drawn. A groove that is wanted, drawn with the thread or by itself, is named in the hand-over with its width, Ø, place and the radius in its corners.
- A thread that runs up to a shoulder without a groove: the Thread panel and the window of Send to Machining Studio say that the last turns there cannot be cut full, with a button that leads to the relief groove of the step. That groove always stands at the shoulder now; for a thread drawn from the shoulder it was made at the tip.
- Slots, entry chamfers, countersinks under the head, the drill of a tapped hole by its name and the limits of its bore go across. A flat bottom that nobody chose says so.
- The seat of a half-round key and a chamfer at the end of a taper are found. The chamfer round the corners of a pocket is no longer taken for the chamfer of a bore.
- In a low window that is not wide, such as half a screen, panels and cards stand under the picture over the whole width, also in the sketch. Before, they were squeezed in beside it: 90 points were left of the model, a sketch panel was 156 wide, and the Export button lay under “Part” and “Drawing”.
- Phone: with the card of the wall thickness open and a panel under it, the part can still be seen and tapped. Before, buttons and pills covered it.
- Phone: when the keyboard is open, a warning at the top of a panel no longer lies over the box you type in, such as the pitch of a thread. With Safari’s bars a long warning takes less of the panel.
- Phone: no button or tick box of a panel is lower than 40 points, and no words are smaller than 12. “What thread or gear?” is no longer cut off at the foot, and the row of tools does not slip up and down.
- Sketch on a phone: a panel that was made larger with More is small again when the sketch is opened the next time, and now its button says so too. Sideways the head of the panel has room for the name of what is picked.
- A balloon of the parts list points at the bare face of its part: where a dashed line from behind ran under the dot, the dot moves aside.
- Several copies of one group whose parts can move: when a joint of one copy is turned, the parts that a pattern made inside that copy turn with it. Before, they followed only where the group stood once. A component pattern of such a group shows it as the first one stands.
- Welded frames: where two pieces lie in each other because neither was cut, the step says so, with the numbers of the pieces and the place, also for a brace that goes into a frame made by another step. It is a hint and no error: files open as before, and Trim or extend, or another corner, settles it.
- Big assemblies: the Mate card opens at once. On an engine of 169 components the page stood still for half a minute, because for each line of the list all mates were worked out anew. Each click in such an assembly is a little quicker too.
- The overlap check says what it is at: which part is being built and at which step, which two parts are looked at, and after two seconds how long that takes. On a big machine the same words stood there for up to twenty seconds.
- Stop keeps what was built. In a long rebuild, in the overlap check and in the gaps between parts the engine ends by itself after the step it is at, so the steps before it, the other parts and the pairs already looked at are not worked out again. Only when that one step goes on for long is the engine started afresh.
- Moving a part by hand in a big machine is quicker: the distance to the nearest neighbour and the hint about unmated neighbours look only at what lies near.
- Exploded view: when it is put together again, the view from before comes back. It stayed as far away as the pulled-apart machine needed, and a big engine was tiny in the middle.
- Mate What Lines Up with one component chosen reads only the parts that lie near it or share a mate with it: 40 instead of 151 in an engine. It names the part and the step it is at and counts the seconds, and Cancel ends it at once. Screws in Holes says the same.
- Auto dimension: a tapered hole gets one note with its wide end, its narrow end and its depth, such as Ø24 TO Ø10 ↧ 18, however it was made. Before, it had no diameters at all. The outside of a taper on a turned part gets the Ø of both ends.
- Auto dimension: the line of a note or of a size no longer runs through the number of another size, where there is room for it. The notes that stand beside the holes by themselves keep to this too, and the letters of the hole table find a corner where no line runs.
- A table that you put somewhere on the sheet stays there, and the views and the picture that the app places keep clear of it, also when the part grows. Where there is no room the scale goes down a step. What you moved by hand stays where you put it.
- Auto dimension lays a long part down, such as a crankshaft, a connecting rod or a bar. Standing, it came out very small.
- Auto dimension: slots, teeth and keyways that come back round a part are given once with their number, such as 12× 7.37. A thin collar has its Ø on the end view, where no line runs through the lengths. Holes that open downwards get their places too.
- A number that is as wide as the room between its arrows no longer covers their points.

## 59

- Send to Machining Studio: the seats of a splined shaft say that they are a spline, and a notch in a housing, half a round or a large taper is no longer taken for a keyway, a flat or a chamfer.
- A number of copies, sides or starts that is not whole, such as 2.5, is still rounded, and the step now says so: “Count: 2.5 is not a whole number. It was taken as 3”.
- Skip copies takes a range too: 3-5 or 3 to 5. Before, it was passed over without a word. What is no number is named.
- When a wheel with a belt round it is removed, the message says that the belt still lies as it was.
- Section View: a distance typed outside the model says so, and between which two numbers the model lies.
- Send to Machining Studio: two bolt circles about one middle that one hole step made go along as two patterns, each with its diameter.
- The thread on a stud or a shaft that a pattern or a mirror copies is known on every copy: drawings show its thin line there, and the other site hears of each.
- Motion study: after looking for parts that hit each other, one button leads to the overlap check on the way, which tells how deep and exactly where.

## 58

- Motion study: springs that follow another part push by themselves, worked out from their coil, and the motor has to give that too. It can be switched off in the card, and a spring put there by hand counts instead.
- Machines with cams and tables turn about three times faster: what only follows a table is put in place after the rest.
- Send to Machining Studio: what the drawing says goes along with the part. Surface finish, tolerance frames and datums, each with the face it stands on, the general finish and the general tolerance, broken edges, notes, treated lengths, and sizes that got their limits on the sheet. The other site can choose finishing tools from it.
- The window of Send to Machining Studio says what comes from the drawing, and names every sign that could not be tied to one face, with the reason, such as one on the corner between two faces. Nothing is guessed: such a sign goes along in words.
- Chamfers, round corners, keyways (in a shaft or in a bore) and flats go along by name, each with its sizes and its place. They are read off the finished solid, so it does not matter how they were drawn. A blind hole says whether its bottom is flat, a drill point or round, and what the part itself warns of goes along too.
- It works from every view: turned, mirrored, a section, a detail, a view from behind, a part that lies turned on the sheet, several sheets. Sheets of another configuration are left out, and it says so.
- Holes go across with more: which ones belong to one pattern and the circle they stand on, pitch and class of the thread, steps and countersinks from the far side, limits and fit of a bore. The material says what family it belongs to and how strong it is.
- When only the drawing changes after a part was sent, such as another finish, the other site hears of that too.
- A paper-thin wall that two steps leave by a rounding is named. Two cuts that should meet but miss each other by 0.007 mm left a skin across a hole, and the part passed as good. Now the later step says it: “A wall of only 0.007 mm is left between “Seat” and “Room below”, at X 0.83, Y 0.42, Z 10. Let one of the two cuts go a little further”. Flat, round, conical, ball and ring faces are compared, also a bore that nearly breaks out through a side and two bores side by side. Show where lights the place up and goes close to it, It is meant keeps the step quiet. The same words stand in the status bar, under Problems, in Wall thickness and in the full check.
- Foils, folded foil, threads, fits and everything whose thin size is typed somewhere, such as a membrane of 0.015 mm, are left alone. In 331 parts of real machines nothing else was named than the two walls that had been the fault.
- Interference: an overlap that is thinner than the check can tell on parts with many round faces is no longer dropped without a word. The true shapes are asked how deep the two are in each other there. From 0.001 mm on it is an overlap like any other; if they only touch, nothing is said; what stays open is listed as “too thin to be sure”, by name, with a button that works out that one pair exactly.
- Scripts: `interference()` gives these pairs as `unsure`, `exactOverlap('Valve', 'Cylinder')` gives the volume and the thickness of what two components share, `thinWalls` in the state and the full check of a part gives each thin wall with its two steps and its place. `setFeature` takes `say`, `dir` and `when`; before, it refused them.
- Sketch: a circle, a point or a line begun on the middle of an arc or of the end of a slot belongs to it from then on, as it already did on a circle, and so does a slot whose end is drawn on a hole. Before, a hole drawn on the eye of a lever stayed behind when the lever got longer.
- Sketch: large arcs are drawn round at every zoom, not with corners. The panel gives the exact area and length of an outline with arcs; before, both were up to 0.1 % too small.
- Sketch: with Smart Dimension or Relations, a click on the lowest or the side point of a bore takes the bore. Before, such a point was taken as the axis of the sketch that runs through it, and often nothing happened.
- Sketch: when a side beside a rounded corner is bent, or an arc takes its place, the corner loses its radius and the sketch says so. Before, the corner only looked sharp, and the step then gave no solid.
- A number typed with a decimal comma, such as 12,5, is a number like any other. Before, it was kept as a formula: it was shown with Σ, its arrow could not be dragged, and a size for one configuration only was not stored.
- A length of a sketch that is typed on the model is checked as in the sketch. Before, a leg of a bracket could be made 0 long there, and it was gone without a word.
- Shell: where a side is open the wall may be thicker than half the part, such as a tray 8 high with a wall of 4. Before, this was refused with “Wall is thicker than the part”.
- Fillet, chamfer and flange: a click on the bright line of an edge that is picked takes it off again, as the panel says. Before, this worked only where an edge of the finished round lay close by; elsewhere nothing happened, or “No edge there” came.
- When a step is moved or deleted, the steps that need it are found by their whole name. In parts made by a script, a step called b1 was also taken for b10, and the wrong step was named.
- Mended, sections: a cut square to a bore shows the circle of the bore. Before, the hatching stopped there but the line round it was missing, on every tube and every block with a bore.
- Mended, PDF: after the signs Ⓜ, Ⓛ and Ⓣ in a note, whatever came next in that row and in the rows below it was not drawn, and some viewers could complain about the page.
- Mended, hole notes: a row, a circle or a mirror of blind holes has one note with the right number, 4× Ø6 ↧ 7. Before, the first hole had a note of its own. Shallow holes from above no longer say FAR SIDE, and a hole from above and one from below are two notes.
- Mended, hole notes: the depth is the one of the step. Before, 10.16 (0.4 in) could be written 10.15. And a number that ends in a 5 is rounded up as it should be: 1.125 in is 28.58 mm, 1/16 in is 0.063.
- Mended: every copy of a tapped hole shows the thin circle of its thread, not only the first one.
- Mended: cones, countersunk holes and taper holes have their centre line from the side, and Auto Dimension gives a cone its two diameters.
- Mended: a welded frame of rounded tubes no longer gets a chamfer such as 4.24 × 45° that is not there.
- Mended: a view with sizes that is turned on the sheet by any angle keeps every size on its point. Before, some turned red and some showed another number, such as 81.5 for 80.
- Section View: a tap on a centre line cuts exactly along it, not a hair beside it.
- When the scale of a sheet changes, because a view was added or the sheet got smaller, sizes that Auto Dimension placed move aside where they would stand on each other. What you have dragged stays where you put it. Tidy the Sizes does the same.
- Look It Over also names a number under the arrow of another size, a table that lies on a view, on another table or over the border, and a view on the title block.
- Hole notes keep clear of the letters of a cutting line, and a detail that you have not moved keeps clear of the sizes of a section.
- The parts list and the table of sizes as CSV open in a spreadsheet with ä, ö and Ø as they are.
- Mended: pulling a round part by an arrow in a direction its mates do not allow could spin it round its shaft by any angle, and the machine with it. It stays now, and the message says which mate holds it.
- Mended: after Undo while parts are being moved, the bar with Stop when they touch and Done was gone although the tool was still on.
- Mended: a spring that follows now also follows a part that moves inside a subassembly. Before, it kept to the subassembly as a whole and ran right through the machine. Grouping what it rests on, and breaking up the group, keeps it where it was.
- A subassembly with “Parts inside can move” also moves when its parts are mated only to parts outside it, such as a cam and its valve without their housing. Before, the group was stiff. Turning it leaves a part inside that is held by something outside where it is.
- Mended: putting parts that stand turned into a subassembly, or taking them out again, could turn them: gears lost their mesh by part of a tooth, a limit on an angle began to count from another place, a part that follows a table jumped back to the start of the table. Nothing moves now.
- Copies made by a pattern go along when the parts they repeat are put into a subassembly by a script, and they follow when a part inside a flexible subassembly moves.
- In a new subassembly the part that cannot move at all is the one the others stand on, not simply the first one.
- On a phone every box and button in the cards is at least as tall as a fingertip, and the small words under the pictures are a little larger.
- Mended: in an assembly without mates, moving a part right after Undo was no step of its own. The next Undo took away the step before as well, such as the parts that had been put in.
- On a phone a small wheel or shaft that can only turn is easier to turn by hand: the arrows and rings that its mates block, and that lie right over it, let the finger through to the part. Before, the drag was refused.
- Mended: switching “Parts inside can move” off and on could shift the limits of the mates that hold a part inside.
- Mended: breaking up one of several copies of a flexible subassembly put its parts back to where the first copy had them.
- Mended: after the exploded view came together again, a squeezed spring was drawn as long as it was made, and ran through the part it rests on, until something moved.
- Copy with mates says which mates it does not copy, such as a hinge, a gear or one that follows a table.
- The overlap check looks along the way too. Press Interference Detection and choose Where it stands or While it moves. The app proposes what moves the machine (the motor of the last motion study, else what takes most parts along) and how far: one full cycle, such as two turns where a camshaft runs at half the speed of its crank, or the whole way of a slide. It gives a list of the parts that run into each other, with the angle or the place where it begins, where it is worst and where it ends, how deep and how much. A tap puts the machine there and shows the two parts, with what they have in common in red; Back puts it back. Any other change puts it back first, so nothing is moved by looking.
- It begins with a place every 3° or so and looks closer by itself where parts come near each other, down to about 0.4°. The step can be typed. Overlaps of 0.05 mm are found, such as a wheel whose disc touches the tips of its pinion every tooth. The exact solids have the last word, so a shaft in its bearing, a ring in its bore or two gears that only touch do not turn up. What overlaps already as it stands is listed apart.
- It shows how far it is, can be stopped, and keeps what it has found until then. Where everything turns evenly, as in a gearbox, the places are reckoned from the first few, so nine turns of a shredder with 395 parts take some ten seconds.
- Scripts: `interference({ moving: true, drive: 'Crank', from: 0, to: 720, steps: 240 })`.
- Mended: a file whose mates follow a table, without saying where the wheel and the part stood, moved those parts when it was opened. They now stand where the table begins, as it is written down.
- Mended: how deep an overlap is was said too small for compact shapes: a block 10 mm into another was called about 4.6 mm deep.

## 57

- New mate: Follows a table, among the mates that move. One part slides or turns so far for every angle of a wheel, as a cam moves a valve or a feeder, with a smooth curve between the rows and the curve drawn in the card. The table can be typed or pasted, and works in a motion study and on a drag.
- Springs that follow: right-click a spring in an assembly, press Spring that follows and tap the face its far end rests on. From then on it gets shorter and longer while the machine moves. The card says how long it is now and, for a coil of round wire, about how hard it pushes. Its weight, drawings and files keep the length it was drawn with.
- More standard parts, each size checked in two sources that are free to read: bearing units with a square flange (UCF), an oval flange (UCFL) and a foot (UCP), 204 to 212, as one plain solid each; taper bushes 1008 to 3030 with the bore you pick; slotted round nuts DIN 1804, M8 × 1 to M100 × 2; bearing lock nuts KM0 to KM20 (DIN 981) with their tab washers MB (DIN 5406); hex nuts of grade C (ISO 4034) and plain washers of grade C (DIN 126, ISO 7091); and the ball bearing 6312.
- In the window of standard parts a bearing unit, a lock nut or a tab washer is also found by its number alone, such as “pillow block 205” or “KM 5”. The group of pins and keys is now called Pins, keys and bushes.
- Sheets and rollers with many equal holes round a bend are made up to four times faster: one hole is cut and the others are set in as its copies. A rolled sieve with 167 holes folds in 9 seconds instead of 41.
- Mended: a long tube with openings cut into it could show flat dents, and its skin, which the overlap check uses, was off by the same amount. The solid was always right.
- Mended: a shaft could stop by itself two hundredths of a degree before a quarter turn, with “does not let it go further”, when it lay in the assembly in a certain way. The angles are now exact there too.
- Mended: after typing quickly in the search of the standard parts, some pictures stayed blank although they had been drawn.
- Mended: heat-set inserts and lengths of standard sections came into a project without a density, so they weighed nothing. Those already in a project weigh the right amount too.

## 56

- Patterns of components: in a row each copy can be turned a little further than the one before, as the blades of a cutter on a six-sided shaft; round an axis each copy can stand a little higher, as in a spiral stair.
- Scripts: a motion study takes a part inside a flexible subassembly by its name, “Box/Shaft 1”, as turning does.
- Mate what lines up: bent sheet or any part of a round that lies in a round cut-out of the same size is found, such as a sieve in its two end plates.
- A project opens also when a step that is switched off, by hand or by its rule, holds a size that would be too small while it is off.
- Many equal outlines laid round a face, such as the holes of a sieve, are made once and then copied, so this is much quicker.
- A rectangle takes a corner radius of exactly half its width: it is then a slot. An outline that crosses itself says where, in x and y of the sketch.
- A formula written where a place in a sketch belongs, as a script or a file can do, is refused by name. Before, that corner was left out without a word, and the part came out wrong.
- A size cannot be called by a word the app needs for itself, such as throw or new. Before, every formula of the part failed.
- Holes drawn as points on the front or right plane, a little way out from it, stay where they are when the file is opened. Before, they could move sideways by that distance and miss the part.
- Turning a part names also the groups inside groups that moved with it.
- Motion study: what turns inside a flexible subassembly counts now, with its weight, its joints and its friction, and can be what drives the machine. Before, the forces in the joints were left out without a word, and friction with them.
- A concentric mate that is locked to a part inside a flexible subassembly stays locked. Before, the lock was lost and the two turned on their own.

## 55

- What took long, on Evaluate: every wait of more than two seconds and every moment the page stood still, with the part, the steps and what was pressed before. The list stays on the device and can be copied.
- A click in Measure answers about ten times quicker on a part with many faces, and big parts rebuild quicker: the centre of mass was worked out again every time.
- Threads on a shaft can be noted only: the shaft stays smooth, the drawing and the hand-over name the thread, and it is done at once. A thread that is cut can begin square, without its lead-in.
- DXF: where lines branch, as in tabs that are cut at a slant, the way round the outside is the outline. The lines across it are left out, and the window says so.
- A sheet drawn with its own rounds no longer asks for a bend radius, and the middle plane works for sheets too.

- Big parts: Wall thickness and Full check no longer stop the page for many seconds. They are four times as quick, show how far they are, and closing the card or the window stops them. “Nothing under the limit” never stands beside a number that is under it any more
- Big parts: a click that the engine has to think about, such as a face in Measure or the face for a hole, says so at once in the status bar. Before, seconds went by as if the click had missed. After two seconds it counts, names the step the engine is on, and Stop ends it
- Big parts: a rebuild shows which step it is on and how many there are, such as 16 of 45, and Stop, after two seconds. Going to another part gives up the rebuild of the one that was left, and its solid no longer stands under the name of the new one. A part that was built before is there at once when you come back to it
- Compare: a bore or a pocket in a part with very many faces is read on its wall, not only on its rim. Before, a bore 2 mm too large on a casting came out as “100.00 % within 0.1 mm” on one of the two sides
- A word in a number box that is no size says so: “There is no variable called …”
- Flat pattern: a bend is found again when its first corner is a hair off, as happens in parts drawn in inches. Before, a bracket of 0.050 in with a bend of 45 degrees lost a leg, and nothing said so. What is left out of a flat shape is now always said
- Flat pattern: where a cut goes slanting through a bend, both sides of the sheet are compared all along, and the note says how far their edges are apart from 0.01 mm on, and how to get one edge that is right on both. Before, up to some tenths of a millimetre went without a word
- Inspection sheet: Ⓜ and Ⓛ count. The size measured on the same piece gives the bonus, the sheet says what is allowed and the size of the gauge pin or hole, and a piece whose size is not measured yet is not called out. Before, good parts were. A position can also be typed as its two deviations, 0.05 0.03
- Drawings: a tolerance from the model is converted when the sheet is in another unit than the part, such as a part in mm on a sheet in metres, or a part in inches that a script puts on a sheet in mm. Before, ±0.1 mm became ±0.1 m
- Welded frame: square and rectangular tubes take an inside radius of their own, for hot finished sections (EN 10210). Left blank it is the outside radius less the wall, as before
- A step that adds to the part is joined to it also where merging level faces would break the sum. Before, a plate under two ears that end level with its edges could be made a hair smaller without a word: the part then fell into three loose pieces, and a round between them was refused
- Sketch: a corner, centre or edge of the face under it that a new shape is drawn on is kept as a relation. Before, a cut begun on the corner of a part slid off that corner as soon as its first size was typed, without a word. A size that leaves no room for such a relation takes it away by itself
- With a step open, a number typed goes straight into its first size (depth, angle, radius). Before, it turned the view. Enter on a tick box is the OK of the step
- Material: the density is read with its unit as drawings write it, such as 0.0079 g/mm³, 0.101 lb/in³ or 7850 kg/m³, stands in lb/in³ when the project is in inches, and both units are shown while it is typed. Before, every number was taken as g/cm³ without a word, so a weight could be wrong 1000 or 28 times
- Interference: two parts whose sides lie in one plane are found when one stands in the other, with the volume. Before, such a pair was passed as clear, also by the full check: two posts of the same width, one 2 mm deep in the other, gave “No interference”
- Motion study: friction counts in threads too. Before, a screw jack with friction was worked out as if its thread had none, without a word, and its motor seemed to need a quarter of the torque. A joint can have a coefficient and a radius of its own, such as the collar under the head of a jack
- Parts that push each other: two that run into each other where they stand are named, as nothing stops them. Before, this was passed over without a word
- Motion study: a force can act at a place of its own, not only at the middle of a component
- Scripts: `subassembly` puts components together, stiff or flexible, `swap` puts another part in the place of a component, `belt` runs a belt round wheels; a mate can hold a part inside a subassembly, written "Subassembly/Part: place"
- Stress check, results by direction: besides the stress all in one (von Mises) there is the largest pull, squeeze and shear, the stress along X, Y and Z, and the shear in each plane. In the list of pictures, at the spot that is tapped (all nine at once), in the report, and in `stress({ read })` and its `most`
- Stress check, supports: an edge can hold a part, or a line across a face at any X, Y or Z. An edge can be held fast or only slide along itself. A new support stops only the directions that are lit: a beam that rests on two edges, a plate on a line
- Stress check: a tap takes all faces that go on smoothly into each other, such as an outline from a formula that is made of 48 narrow faces, with a button for only the one that was tapped. A load says how much face it has. Before, one tap loaded one narrow face, without a word
- Stress check: Fine goes on from what Normal finds and never uses fewer pieces. Before, it could take 29 thousand where Normal took 46
- Stress check: frequencies, buckling and strength of thin plates and long bars need about half the steps, and a plate that lies square gets four pieces across its thickness instead of eight. A free plate of 500 × 500 × 25 mm now gives its frequencies; before, there was no answer in five minutes
- Stress check: what can still move is named more exactly: a part that is held on one edge can turn about it

## 54.1

- Measure, then Change it: a distance that was only drawn, without a size on it, is found now. The side moves and gets a real size. In a part with many steps the search shows which step it is on and keeps going as long as it gets on, and the number you typed stays in the box.
- A round on a sketch corner keeps the radius you typed wherever the next corner leaves room. Where it cannot fit, it says so.
- A blind hole with a flat bottom is flat, also when a helper asked for it by name.
- A step that a helper put on the front, top or right plane keeps its distance from that plane when the file is opened.
- A cut that hits nothing is found at once, instead of after several seconds on a big part.
- A cut no longer comes undone at the next change. The cut list counts mirrored and repeated pieces of a frame. Bends beside a flange can be trimmed. Moulds tell how far they allow for shrinking.
- Friction counts in the forces of joints, and motion curves from a formula have more points.
- A wall laid round the outside of a leaning shape ends level at its open side.
- Stress: a click reads the exact spot, and very small movements are shown with three digits.
- For helpers: an outline without its kind is taken as a sketch, and a place written beside the outline goes to the step. Turning an imported solid into steps says plainly when it did not work.

## 54
- Send to Machining Studio (Evaluate): the open part goes across to the site for lathe and mill programs, with its exact shape, its holes and their threads, its sizes with limits and its material. Nothing leaves the device. If that site cannot be reached, a STEP file is saved. HANDOVER.md says what goes along. The milling trial is taken out: one place for machining is enough
- The drawing of a whole machine is there quickly, drawn from the picture of its parts. "Work out the exact lines" on the sheet makes it exact; sizes, sections and details do that by themselves
- Drawings: a crumb of a line no longer brings a whole circle along, and a line that leaves the model is left out
- Motion study: on a big machine the panel opens several times sooner and says how far it is while it looks for the way things move
- Loft: guides that its sides pass through, a centre line that the sections stay square to, ends that run smoothly into the part, and how far the sides turn. ↻ takes the next corner
- Sheet metal: Lofted bend goes from one shape to another, in small bends or rolled; Formed shape makes dimples, embosses, ribs, louvres, bridges, lances and flanged holes; Tab and slot fits two sheets into each other. All with flat pattern, on drawings too
- Sketch, Offset: a side that is used up on the way goes, and its neighbours meet; sides that never cross again are joined by a round about the old corner. Before, such an outline was refused
- Assembly: a configuration that a sheet shows is asked about before it is deleted, and its neighbour takes its place
- Replace Face, a new step beside Move Face: tap a face, then what takes its place, another face, a plane, a curved sheet or a face of another body. The part grows or shrinks to it, and rounds beside it are made again
- Welded frame: legs, feet and pieces that are mirrored or repeated are in the list of what to saw, with their number. Before, only the first one was counted
- Mirror about two planes: the hole in the fourth corner is known like the others, and an offset of the second plane counts. Before, a part went to Machining Studio with three holes of four, and its fourth screw was reported as running into the part
- Make a mould: its hint says what to type for a plastic that shrinks, and the number is kept to six places
- A cut stays right when a later step is added. Before, a cut that ended exactly on a corner of a slanting face could come undone at the next change: the piece it had taken away was back, loose in its place, and only the full check said so
- A face that is picked is the one under the finger also where the picture of the part has a triangle of no width. Before, such a part could answer "That face is not flat" wherever it was tapped
- Edge flange: Trim the bends beside it takes off the small piece of a neighbouring bend that stood out at the corner when the flange stands inside the old edge. A corner relief that finds no corner to cut says so
- Fillet has a second kind, Between faces: two faces that need not touch, such as two bosses, or a wall and a floor with a step or a groove between them. What lies between is filled in, or taken away on an outer corner
- Stress check: a Poisson’s ratio of 0 counts. Before, it was silently taken as 0.3. A click on the picture reads that very spot and not the nearest drawn point, and movements under 1 mm are written with three digits: 0.0149 mm, not 0.01. Scripts read spots with `read`

## 53
- Drawings: a round hole or a boss on the far side of a shaft is a hidden line. Before, it was often drawn as if it were in front
- Move Face moves only the face that was picked. Rounds beside it are made again at the same radius, a face that comes level with its neighbour leaves a closed solid, and what cannot be done is refused in words
- Move Face on turned parts and on blocks with a rounded top: only the edges that were round are made round again. A plain hole can be made wider or narrower whatever rounds there are elsewhere
- Configurations: a new name reaches sheets, views and parts made from it. A sheet from before the first configuration stays with it. Deleting one that is used says where first, and the one that stays keeps its material and part number
- Hole: a hydraulic port has its passage and spotface in the window, and its picture ends where the port ends. A countersink or steps on the far side wait while the hole is blind
- Flat pattern: rolled sheet, half pipes and pipes with a slit are laid flat along their neutral line. Bends keep their numbers when a hole is added
- Split into Two Parts: the pins go along when the part gets thinner or thicker. Curved Sheet over a round opening lies on the right side at every height
- Drawings: pockets, grooves, blind bores, keyways in a hub, thin rims and lengths with limits get their own size. Flange holes get count and hole circle, repeated steps one size with their number. Two numbers no longer stand on each other, tables keep clear of the views, stepped sections run in every direction
- Sketch: Trim closes belts and levers from two circles and two lines, and works with ellipses and curves. A line across an outline parts it where areas are picked. A converted outline follows when a round changes its size
- Millimetres and inches: every length of every shape is turned over, and the message comes after it was compared
- Variables: a new name reaches every place where it is used. A name that is taken is refused before anything changes
- Machines that run: a table on a long screw follows the finger over its whole way, up to its limit. A motion study is worked out several times quicker, as every place begins where the one before points to and is then checked against every mate. The label at the hand shows what really moved, and names the mate that holds a part
- Large assemblies in motion are drawn lighter and get sharp again as soon as they stand still
- The first sketch of a new project comes back after the page was closed. The red cross takes back the open step only
- Save for Printing names the part it saves, and in an assembly that is the one that is chosen. A new cut that would meet only air goes the other way
- Frames: several pieces are trimmed by several others in one step. Corner plates that overlap, welds that stand free and corners that lose their round are told
- Print check and Save for Printing judge what hangs free in one and the same way
- File names keep letters of every language, and 12.5 stays 12.5

## 52.1
- Save with its shapes and opening such a file work also where the browser keeps nothing (a private window, a full disk). Before, everything was built anew without a word

## 52
- Milling, a trial: a drill starts above what still stands over its hole and is driven through the stock too; the window belongs to one part and says when that part has changed; bridges are as high as asked; round openings drawn in a sketch or taken from a photo get their drill; a slot as wide as the tool is cut
- Auto Dimension: a keyway gets width, length, depth and place; two seats of one diameter both get it; a number pulled out over a groove stands clear of the lengths; a bore made with Hole carries its limits (Ø20 H7 THRU), on the sheet and in the inspection sheet
- A double click on a hole note changes the hole on the model. A size of 0 is refused with a word
- Large assemblies: leaving a drawing frees the engine for the next click; the threads of a parts list are weighed once and remembered, with a count while it runs; one mass in all places; a subassembly goes out under its own name; two parts with one name each get their own balloon
- Drawing of a subassembly by itself: press Drawing inside it, or choose it under Model. Its views, parts list, balloons and mass are its own; a small one fits into a link
- Gear, rack and belt mates follow the teeth and the wheels when a part changes or is swapped; a belt that is removed or sleeps lets its wheels go
- Motion timeline: a table on a long screw is ready in seconds, not minutes. Looking into a subassembly is no step to undo. A measured spot in the exploded view stands on the part that is seen
- Parts list on the sheet: a list that is too long stays on the paper, says how many rows do not fit, and offers the larger sheet or a further one
- Sketch: only the open line becomes a wall, the closed outline stays solid; the two pieces of a cut line stay in line; the view follows a long line that is typed; a phone that is turned keeps what was in sight
- Part from a Photo: says when the part reaches the edge of the sheet and when something else lies on it; a sheet chosen by hand stays chosen
- A link of a part that is made from another opens the part that was meant; a part from a photo fits into a link and a code
- A fit begins with h6 on a shaft and with H7 in a hole
- Tangent on two circles, one inside the other, is no longer refused now and then

## 51
- Save with its shapes (File): the project file brings its built shapes along, so a large machine stands there at once wherever it is opened, on a phone too. Save project stays as it was
- Machines with many slides, screws and gears move quicker: only what hangs together with the moved part is worked out
- Part from a Photo: lay a flat part on a sheet of white paper, take one picture, and get a real sketch with lines, arcs, round corners and holes, and a solid. The sheet gives the scale and takes the slant out of the picture; the height of a thick part is allowed for. A4 or Letter is told apart by itself. Sizes can be rounded, one measured width scales the rest, the photo stays under the sketch. Everything happens on the device
- What Thread or Gear Is It?: a diameter and the length over a few threads from a caliper give the standard thread, with what tells the next one apart; teeth and tip diameter give the module or DP of a gear. One press makes it
- Milling, a trial: from above with one flat tool, layer by layer, with bridges that hold the part, then drills for the holes. The stock is shown as it is cut away. The file for the machine (GRBL, LinuxCNC, Mach, Fanuc type, Haas) is read back and driven through the stock before it can be saved; speeds and feeds are typed, never made up. Not run on a real machine yet
- Assemblies: screws and gears follow any large move at once, also when a component was drawn far from its own zero, such as in a whole machine
- Drawing, double click: a size changes the model it was taken from, a view opens the part at the step that made that line. A drawn size that no single number of the model makes can be changed by what it hangs on
- Issue and Changes: issue a drawing as a revision, and see from then on what is different, with the old and the new value and a small triangle beside each changed size. The words for the revision table are drafted, the numbers of the inspection sheet stay, and the inspection sheet can show only what changed
- Limits typed in the model (such as h9 or ±0.05) appear on the drawing, and follow it when it changes. Where It Is Used shows for a part its assemblies, drawings and the parts made from it
- A link and a square code on the drawing that hold the model itself: scan it, and the model opens, without any server
- Auto Dimension: bores and narrow grooves of turned parts, chamfers as measured sizes that follow the model, overall sizes once and with Ø. The parts list page, its file and the balloons have the same numbers
- Dome: cuts and joins where it meets something else, on long narrow faces too. Mould halves follow the part. Shell on free-form sides takes seconds where it took minutes
- Sketch: a circle cannot turn inside out, impossible sizes say why, Ctrl+Z right after a fillet, offset or pattern, turned shapes stay square, Fully Define is many times faster and can be stopped
- Safer files: an imported solid survives undo, closing the page and a damaged file; the newest earlier version of every project is kept; part numbers and foreign letters stay whole in STEP and zip files
- Put right: limits when the project changes between mm and inches; a size does not slide to another hole when its own is gone; depths of holes that begin under a skin

## 50
- Wrap: a sketch laid round a cylinder or into a bore, raised or sunk, at its true length. Exact, also in STEP. Draw it on the spot that was clicked, or choose a sketch first. Letters too wide to stand one by one go round as well
- Dome: a round top or a dish on every flat face that is clicked. Exact over round and oval faces (part of a ball, half an ellipsoid); over any other outline it bulges like a skin with air behind it, and its height is the one typed
- Mould Halves: two blocks with the shape of a part in them, for casting. Where the mould opens is worked out from the part, and it is told when something would lock. Pins, a pour hole, an allowance for shrinkage. Both halves follow the part
- A part taken into another one can be made bigger by a percentage
- Auto Dimension on turned parts: chamfers are given by one note (4× 0.68 × 45°), measured is to the shoulder and not to where a chamfer begins; wrench flats get their width and place; the rim of a chamfer gets no Ø; the same Ø is not repeated in the next view. Notes of holes no longer lie on each other
- Look It Over no longer calls circles round one middle "given twice"
- Screws in Holes: a hundredth of a millimetre no longer asks for the next longer screw
- Put right: the overall size of a part with free curves could read too small (11.91 for 12)

## 49.3
- Drawing, Auto Dimension: every hole gets its place, also where two lie close together. A note with a leader points at the hole and not at the round boss about it, and round ends get their Ø. On turned parts a slot is no longer taken for a diameter, and a hole across the part is placed by its middle. When the sheet comes out smaller because of the sizes, they are set out again for that scale. It waits for the exact lines instead of asking to try again
- Drawing opened from a part shows that part. A size that stands on the sheet already is said when it is put on a second time
- Screws: a set screw or cap screw goes into a hole in a round face, such as the hub of a wheel. When there is no hole at the spot, that is told
- Hole: a click on a round edge, or a hair beside it, puts the hole in its middle
- Convert Entities: a tick takes the whole outline with one click, also of the part beside it
- Enter leaves the box with the project name

## 49.2
- Hole: the hole is drawn from the side at the top of its settings, cut open, with its sizes on it. Depth, thread depth, Ø and counterbore depth can be typed there. Under it: the bottom (flat, drill point, round), what the depth is measured to (the full diameter or the tip) and how far the thread goes (all the way, 2 × its Ø, a depth)
- A round bottom for holes and slots, exact, also in STEP
- Cut the thread for real: one press adds real turns to a tapped hole, for printing
- Wall thickness: Smart Dimension on two circles or arcs round one middle gives the wall between them, on a drawing and in a sketch. Measure did so already
- Put right: behind the sketch of a part edited in its place, the neighbours were a web of crossing lines (since 49)

## 49.1
- Exploded view: every part leaves the way it can really come out, none goes through another. It is worked out once, when the slider or Play is used for the first time, and kept with the project
- Can it be put together: a screw in its own thread is no wall any more, also in a blind hole
- A pattern of threaded holes that is mirrored keeps the mark of every thread
- Screws in Holes looks at all parts when the chosen one has no free hole
- Linear pattern: the second direction can go upwards too (Dir. 2 spacing Z)
- Sketch: after a typed half number the next line stays level with it; a slot begun on the origin is tied to it; the name of a variable can be typed while a shape is drawn; the hint at the bottom goes with the chosen tool
- Pattern along an edge: a blank spacing is told at once
- The app has an icon of its own: in the tab, for bookmarks and on the home screen. A letter P made as a machined part, with a bore
- The bar of a part edited in its place no longer lies over the bar with the planes; Ctrl+Z also works after a choice in a list

## 49
- Parts that push each other: a cam lifts its follower, a ratchet, a Geneva wheel, a stop. A pushed part is brought back by its weight or a spring; the study gives place, speed, the force of the spring and the torque of the motor
- Motion timeline: several motors on one ruler, one after the other or together, dragged with the mouse or a finger. Graphs, a table, a check for collisions at every moment, and a film of it
- A mate along a path: a point of a part stays on a run of edges or a line of a sketch
- Large assemblies take under half the memory. From a certain size they are drawn lighter by themselves (sizes and files stay exact). A project too large for the device asks before it is built
- Standard parts: 27 more kinds (button, low, pan and flange screws, set screws, lock nuts, inserts, pins, keys, O-rings ...) and 12 families of sections (beams, channels, angles, tubes, T-slot bars), found by name, number or an everyday word. Grooves for rings and keys, holes for inserts. Every size has two sources that agree
- Sheet metal: base flange from an open line, unfold and fold, hems of four kinds, closed and mitred corners, reliefs, a flat pattern window with the list of bends. Flanges over 90° set back rightly
- Clicking an edge takes it from a few pixels away, and it lights up first. An edge or face that has gone shows as a red row; the next one picked takes its place
- Faces and edges are found again on the step that made them, so that a later change moves them less often
- Patterns and mirrors take ribs, flanges, fillets and chamfers. One sketch can serve several steps. Every size of a step has a name for formulas
- Mass properties: exact mass, centre and moments of inertia from the solid, in the units and from the place wanted
- Command search knows more words. The list of variables goes on to the next row with Enter
- Welded frames: a piece trimmed or made longer to another piece, a face or a plane; corner plates and end plates; weld beads with a table; the kind of corner chosen by a dot; a cut list with numbers and the angles of the ends
- Put right: a wrong volume of some solids with free curves; hems and flanges over 90°

## 48.3
- Large assemblies with many mates move: the crank of an engine of 120 parts follows the mouse, and the motion study opens in about a second. What hangs together as one piece is moved as one piece; screws, rings and bushes ride along
- A part that only others are mated to is no longer taken as standing still when that holds everything up

## 48.2
- Right click: the browser's own menu no longer comes up beside or over the menus of the app (Windows)
- Parts list on a computer goes down to the lower edge

## 48.1
- The mark of the origin lies under the sizes, so that a number at the origin can be read
- A formula that is half typed no longer loses the cursor

## 48
- On a computer a sketch lies inside the normal screen: the top bar and the tree stay, the tools stand in the tab Sketch with Exit Sketch first, tick and cross at the top right of the drawing area, the panel of a tool takes the place of the tree, and the bottom bar says where the pointer is, how far the sketch is defined and which sketch is edited. Extruded boss, cut or revolve pressed while drawing finish the sketch and go on
- A view cube in the corner of the 3D view, on phones too: a side, an edge or a corner turns the model to that view, a drag turns it freely. The space bar shows a see-through box round the model to click on. The view turns there instead of jumping
- Pull arrows: a closed area of a sketch gets an arrow; pulling it makes the solid, into the material it cuts. A ruler beside it gives round lengths. The end of an extrude, and the height of a block, cylinder or tube, are pulled the same way
- Right-click menus in many more places, with the most used tools as pictures on top: steps, folders, material, variables, bodies, planes, origin, mates, patterns and the empty tree; faces, edges and the empty view; the view while a panel is open (OK, Cancel, how far); numbers (the value before, twice, half, a variable of it); lists of picks; folds; tools, tabs and bars; everything in a sketch. On a phone a finger that rests on a step opens its menu
- Folders in the feature tree. Remarks on steps. What a step needs and what needs it. Lay a step on another plane or face. Zoom to a step
- A strip of boxes at the right edge: library, material, appearance, properties, standard parts, the parts of the project, and pictures of the views to put on a sheet
- While a panel is open, the tree waits folded at the top left of the view (key C). A plane or a step clicked there goes into the panel
- Drawings and the parts list have their own right-click menus: on a view, a size, a mark, a table, a row, the sheet and the empty table. A menu names what it was opened on
- Sketch on a phone: tick and cross on top with the state in words between them, the tools in the same order as on a computer, the panel of a tool as a sheet from below that can be folded
- Measuring on a phone keeps the picture at its size when the second face is tapped
- The origin has a mark of its own: a ring with three thick arrows that keeps its size on the screen. It is there from the start; the eye in the tree takes it away
- Sketch: a new size or relation moves only what it has to, to the nearest place that meets everything. Before, a short line far from the origin could shrink to a point
- Put right: a size or relation to the edge of the part, in a sketch on a flat face, could turn that edge into part of the outline, and a cut then took away the wrong side
- Smart Dimension on a computer: click the line, click where the number goes, type. The box opens beside the line. A new size and its number are one step back
- Two slow clicks on a name change it. A face picked in the view brings its step into sight in the tree. The bottom bar says what the button under the pointer does. Tools and tabs can be hidden, tools put into the S box, and the words under the pictures switched off. Shift+C folds the tree. Normal To pressed again looks from behind
- Cancel in a panel takes back what was changed in the panel, no longer a new name given before it was opened

## 47
- Sketch keeps a sketch. When it is done it stays in the tree and in sight, and a row offers what can be made of it: Extrude, Cut, Revolve, Loft, or nothing for now. Several steps can use the same sketch. Extruded boss, pressed first, still leads through the sketch to its panel, and also offers the sketches that wait. Cancel of an extrude no longer throws away what was drawn: it stays as a sketch. A tap on the lines of a sketch brings the row back
- Sketch, drawing tools: words that take the part number, name, material or a variable; spread along a line, thin, slanted, turned letters, single-stroke letters to engrave, words taken apart into lines; Offset of one side or a whole chain; Convert the outline seen, the line where the part is cut, and shapes of other sketches, all following the part; Trim everything inside or outside a shape, keep what is cut as guide lines, a step in a line; ring patterns with sizes; several pictures, one colour of a picture made clear, a clean picture drawn as lines and arcs; blocks: a set of shapes held as one, put in several times, changed in one place
- Sketch, sizes and relations: rows of sizes as a chain, from one edge or from zero; the length all along a line; sizes to a curve or to the side of an ellipse; from the middle of a line; Fully define with a choice of relations, start and side; relations at a crossing, one size for several, same length along, smooth joining with the same bend, where an edge goes through the plane; what is caught next, steps for length and angle; sizes that give way to the hand; a size with a name, locked, or marked to be inspected
- Sketch, curves: handles with strength at the ends, smallest radius, fewer points, curves pulled by their points, a smooth curve laid along lines, part of an ellipse, parabola and conic
- Holes: drills by number, letter and fraction, dowel pins with the class they are reamed to, holes on several faces in one step, some left out. Threads: by turns, start angle, level with a face, tapered pipe threads outside
- Fillet by its width; fillet and chamfer on a part of an edge. Rib with draft. Loft with a wall, and with sides that stand square to its ends. Patterns repeat tapped faces or whole bodies, and each copy can have a size of its own
- Several planes in one step, a point as a step of its own, the round bar a part comes out of. size_x, size_y, size_z, volume and area of the solid above can be used in any number
- Cut along a line that is drawn or along a curved sheet; an opening closed by its edges. Sheet metal: settings of the part, a flange up to a corner, square or parallel to a face
- Try sizes: limits on the outer size, the volume, the mass or a kept distance
- A duplicated part keeps its planes, axes, sketches and repeated steps; a new K-factor reaches the bends that are there; a change of unit takes the new sizes along
- Drawing: two models on one sheet; which bodies a view shows; a view pulled apart by itself; views beside a view by pointing; details and views in a free outline, with a torn edge or none; several breaks in one view; any view turned; gaps where lines cross; one size in another unit; angles from one edge or on round an arc; more sizes added to a row later; notes turned; balloons in a square or a circle; hatched areas, also to a depth along an edge
- Assembly: a component turned in a step of the exploded view; the smallest distance between two tapped faces; positions counted from any origin; mass in any unit and decimals; Coincident with an offset; countersunk screws and set screws among the standard parts
- Motion study: the motor can follow a table of places over time, in one smooth movement or with a stop at every row, or a formula of t. All results are then shown over time, forces in the joints included
- Undo no longer counts looking at another part as a step
- On a phone the model stays still for a moment after a tap, so that a quick second tap hits what one sees
- A typed turn of a geared component takes its gear train along
- Search: the command whose name holds the word comes first. Gear, ring gear and rack have a command of their own
- A command that opens a project closes a sketch that is open. A table too wide for the window fades at the side where it goes on

## 46
- Gears: a ring with teeth inside, a rack, bevel wheels for shafts at any angle, teeth at an angle (one way or herringbone), a chamfer on the tips, profile shift and a body size, all as choices of the Gear shape. The Gear mate takes the teeth from the parts and knows a ring
- Gear train: also makes a planet set (sun, planets, carrier, ring), a bevel pair and a wheel with its rack, each with what carries it, mated and ready to turn. It says the ratio, and what does not fit is refused with a number that would
- Motion study: several loads at once, springs and dampers between two places tapped on the model (drawn as springs, with their force), and friction in all joints from their own forces and sizes
- Sketch: centre lines without ends, guide lines that belong to a rectangle or a slot and stay with it, a corner rounded by tapping its two lines (also when they do not meet yet), mirror without the original, and mirror while drawing: one half is drawn, the other follows
- Every cut and every join is checked by the sum of the volumes, and tried in other ways when it does not come out. What cannot be worked out is said. Found by building thousands of parts by chance and comparing them with a second engine that works another way
- Outer sizes: a part with a cut ball could be shown larger than it is, by up to several millimetres
- A skin with a gap is sewn or built again, and where that fails the step that tears it is named
- Rounding many edges with some at fault takes a handful of tries instead of dozens, and more of them are rounded
- About fifty small faults of the screen, found by four testers: keyboard over the fields, no minus key on an iPhone, OK out of sight, tools past the edge of small windows, Esc and Enter in every card, a dark model after the app was in the background, work that was no longer kept, and more
- STEP: threads can go in as plain cylinders. An assembly with a few screws is a thirtieth of the size and opens at once
- Opens quicker: all files of the first screen are asked for at once, and the exact engine starts to load as soon as the page opens, is unpacked while it is still coming in, and is compiled once for all helpers. It also takes less memory
- A part saved for the printer always stands on 0
- For helpers: `shapes()` lists every shape of a sketch with its keys, `drawing` has switches for hidden lines, centre lines, balloons and the exploded picture, `makeTrain` knows planet, bevel and rack, `addMate` rack takes the wheel's size from the part

## 45
- Motion study: the force in every joint, as a list and as a graph along the way, to choose bearings and pins by. One tap takes the forces on a part over into its stress check, with its own mass pulling along. It is worked out from all mates at once and checked against the torque of the motor
- Belt: tap the round faces it runs on, inside or outside the belt, and it is made as a part, with its length and the number of teeth. The wheels turn each other by the ratio of their sizes
- Try sizes: one to three sizes of a part take several values, every mix is built and weighed and, if wanted, put through the stress check of the part. The lightest (or stiffest, or strongest) that keeps the safety you ask for is named, with a graph and a table, and can be taken over with one tap
- Sheet metal: Bend or Jog. A sheet is bent along a line beside any straight edge, or steps up and runs on level. The distance counts to the outside or inside of the wall, or as marked on the flat sheet, and the flat pattern gives the same sheet back
- Edge flange: where two flanges meet, the corner can be closed with a gap, cut square for sheet or slanting for a print
- Drawings, Auto Dimension: sizes go to flat faces and to the middle of rounds, and no longer to where a chamfer, a round face or a letter happens to begin. Posts, pins and collars get their diameter and how many there are, a neck hidden under a collar gets it from the side, a hexagon is given across its flats, a round part has one diameter instead of two lengths, and levers are measured from eye to eye. Hole notes keep clear of sizes. Lines where two faces run smoothly into each other are gone from the views
- Drawings, look-over: also finds notes that stand on each other, and a leader that runs through other words
- Stress check: a narrow gap beside a spring or in a slot stays open. Where it cannot, the check says so in red and asks for finer pieces, instead of giving an answer that is many times too stiff
- "Can it be put together?": a pin in a closed hole is no longer pulled out through the wall, a tight screw whose hole ends at the outermost face is not called stuck, and what lies in a trapped drawer is told with the drawer
- Check interference remembers what it found: asked again after one part was moved, it looks only near that part. A gear train that took a minute per position takes about a second from the second time on
- Phone: long menus scroll to their last line. Before, the end of the project menu lay behind the address bar of Safari and could not be reached. A fade shows that there is more
- One changed shared size builds only the parts that use it. Letters cut into a part with a chamfer no longer take half a minute
- Coincident mates: parts that lie flush already keep the way they stand. A mate, an angle or a place can be a formula with shared sizes. A turn against a limit stops right on it
- Screws in holes: also takes holes a little wider than the drill for a tap, where a screw cuts its own thread in plastic
- Check tab: a part can be marked as bought, then it stays out of the print files. File names keep ×, zip files have their date
- A flat cut along a long thread no longer fails at certain lengths. A printed thread with 45° flanks is not called Tr any more, as a Tr tap would not fit it. When a fillet left the solid broken, the message names that fillet
- For helpers: `setVars`, `open`, `configuration`, `createPart` with configurations, `drawing` with `page` and `every`, `stress` with `part`; `place` says when a part ended up elsewhere, wrong words are refused with a hint, and pictures by `view` are as bright as the window

## 44
- Sketch in space: lines and smooth curves in all three directions, drawn on the model from corner to corner, along X, Y and Z or on one of the three planes, with typed lengths and a radius for every corner or for one. Points can be pulled by their arrows or typed, with variables. Sweep and Welded frame go along it, also round a closed one
- Motion study in assemblies: turn a shaft at a speed or move a mate from end to end, and see the torque or force the motor has to give, its power, and the place, speed, acceleration and turning speed of any component, as a graph. A finger on the graph moves the model to that place, the way it goes is drawn in the picture, and the numbers save as a table. Weight, and a load on one component, count. It also looks for parts that hit each other on the way. For helpers: `motionStudy`
- Mate: Universal joint, two shafts at an angle that turn each other through a cross
- Drawings: several balloons on one leader (a screw, its washer and its nut). The leader of a radius stands square on its arc. The length from one point to the next can be typed in a sketch in space
- Section with two arms at an angle: tap a hole, the middle and another hole, and the second arm is turned into line with the first
- A step can have a rule, such as L > 50, and switches itself on and off by it, in every configuration
- Threads with several starts, an undercut at the inner end, and a start further in on the shaft
- Large projects open many times quicker from the second time on: shapes that took a while to build are kept on the device (200 MB at most, Rebuild empties it)
- Hem in the sheet metal tools. A mirrored copy can stay a body of its own

## 43
- Mate what lines up: finds the mates of parts that already stand where they belong (shafts in holes, faces that touch, holes in one line, the place along a shaft), shows them in groups with ticks, and adds them in one step. What lines up with nothing is named
- Screws in holes: every hole through parts in one line gets a screw, with size and length chosen from the holes, washers and nuts as wanted. Each group can be opened again to change size, length or kind for all of it, and a new hole gets one too
- Edit in place: a part is opened where it sits, with the others faint round it. Their edges show in a sketch and can be copied. A new part can start on a face of another one
- Mates: a concentric one can turn between two angles or stand at one, or need not be exactly in line. Width in the middle, at a distance, at a percentage or free. Distances to the near or far side of round things. Limits on a thread, a hinge held at an angle, coupled slides with a ratio. Planes and axes of the part's own. Sizes can be sums with variables
- The mate list can be searched and sorted. What does not hold comes first and names the mate that is in the way. Pointing at a mate shows both places, and a mate can have a name
- Component patterns: over a length, up to a face, edge or corner, both ways, an L instead of a grid, by the angle from one to the next. They follow when the picked part changes
- "Can it be put together?" is many times quicker: 82 components in seconds, where it did not finish before
- Mass of an assembly: surface area, moments of inertia, measured from any component, and a list of the parts by mass, count, volume, triangles or rebuild time
- Insert Components asks which part, with its configuration, and can put in several in a row. Copy with mates takes several components at once
- Kept sizes can have a lowest and a highest value and turn red outside them. Holes that are not quite in line are found. The full check shows in red where a skin is open. A section can cut along a plane of your own. Isolate can keep the others faint. A step of the exploded view can go along an edge
- Own materials take stiffness, Poisson's ratio and expansion, can be kept for all projects, and the last used ones are on top
- Commands: `mateByPlace`, `fillScrews`, `mass`, `holesOutOfLine`
- A tap in the middle of a hole counts as that hole when a screw is waiting for one, from straight above too, and the picture stays still meanwhile
- Move Component: only along an edge or face that is tapped, and the gap to the nearest part while moving
- Coincident: the middle of one flat face on the middle of the other, and stopped from turning at a typed angle
- Interference: about how deep an overlap is, and what only touches if asked for. A part with a typed weight can have a typed centre of mass
- Exploded view: a step can go along an edge or face that is tapped
- "Can it be put together?" takes along what is in the way, such as a piston with its rings, and names rings in grooves: they have to be spread open. A tube slides off a ring of its own size
- A hole that begins a rounding error below a face is open. A skin of a few millionths was left over it when points were typed to six places
- Screws in holes says which holes were left alone because no screw suits them. A washer round a screw is mated in line with it
- Sketch: text is a tool now. Words stand beside other lines, or on a line, an arc or a circle; they are sized, mirrored, repeated and cut like any outline. Several lines, letter width and spacing, turned over, and {L} writes the value of a variable. The step Text has the same boxes
- Sketch: corners, middles, centres and edges of the part behind it are caught while drawing. Points at equal distances along a line, for holes. A curve from a formula, y from x or both from t. Shift held turns a line in steps of 15°. After a line an arc runs on smoothly, three points stay one tap away
- Sizes in a sketch: a thing can be put on the other side, an arc can show its diameter, two lines a distance apart stay parallel, and a size to a centre line offers the doubled size whichever was tapped first
- Panels of the steps: extrude along an edge, from a slanted or round face, with rounded corners and closed ends; revolve about an edge or a round face and as far as a corner or a face; fillet all edges of a step, and turn a fillet into a chamfer; stepped holes with thread; planes through a corner; scale from the middle or the centre of mass; frames from drawn lines with end and corner plates, and mass in the cut list; flanges with slots, a chosen inside corner, and the face that stays in the flat pattern
- 109 more letters for text on a part, with €, arrows and the letters of the languages of Europe that use the Latin alphabet
- Stress check: a peak in a sharp inside corner is named, with the stress beside it, which can be trusted. Large parts are cut into pieces by a limit of work, not of time, so the answer is the same on every machine. Natural frequencies of a free part are four times quicker
- A tapped hole and its screw count as matching threads in the interference check, in patterns too. Films thinner than 0.00002 mm are no overlap
- A cut that touches a face exactly is tried again a hair larger instead of failing. A flat pattern of a part that is no sheet is refused with the reason
- A step that leaves a part in loose pieces says so when the part is rebuilt
- A file is checked more closely when it is read: dots, configurations and materials nobody knows are named, with the nearest one from the list
- Panels: no text in a list is cut off, a step that was just started waits in amber instead of red, the result of a check scrolls into view, blue icons in the sketcher too
- Everyday words for a material, such as steel, get a common one from the list as a suggestion
- Commands: `hide`, and `view` with only some components shown

## 42
- New stress check, for parts and now also for assemblies. Strength, vibration (at what speeds it rings), buckling (at what load it bows out) and heat (how warm it gets, and the stress that makes). Supports that hold fast, slide on a face or turn on a pin. Forces, pressure, turning moments, a pin in a hole, a force away from the part, liquid, own weight, spinning, and warming up. The pieces follow curved faces exactly, and get smaller by themselves where the answer was in doubt
- It says whether its numbers can be trusted: whether the forces balance, whether the stress had settled, whether the part moves too much for the method, and what is still loose, in words
- Assemblies: where the parts touch is found by itself. Each place can be joined, press and slide, or stay apart. The answer names the part that is worked hardest
- A report to keep, with picture, supports, loads, results and checks; the shape bending or swinging as a moving picture
- Drawings: sizes keep to their own corner when the part changes. A size could jump to another corner that landed on the old spot and read a wrong length without a word. A size whose corner is gone is red now
- Drawings: the curve where a hole or keyway runs out of a shaft is one line, and no size is offered on circles that are not there. Hole notes have numbers in the inspection sheet, and its limits are exact. Threads made with the Thread step are named in hole notes. Section arrows are drawn the way the standard asks. PDF text is in the file once
- 3MF files can be opened. STEP files carry the part number
- A thread on a shaft that has its chamfer already runs out through it
- Assemblies: many equal components are drawn in one go (302 components: 9 drawing calls, it was 911), shadows are worked out only when something moved, cut faces only where the cut goes, and Mate opens at once. A computer without a graphics card turns the view with a coarser picture that gets sharp when it stands still
- Exploded view pulled apart by hand: choose a component, or several, and pull an arrow or the part itself. Every pull is a step with a name, a way and a distance, thin lines show where each part belongs, and Play goes through the steps in order. The automatic exploded view is the start
- Turning a crank takes all rods and pistons along, whichever mate was made first, also inside flexible subassemblies. A turn no longer slides anything along its shaft, the handle turns as far as it says, and a small gear driven by a big one keeps its ratio
- Components without mates that touch what is moved are named: “24 components are not mated, so they stay where they are”
- “Can it be put together?” says when it is not finished, names the parts that were not tried to the end, and can go on with more time
- Mates that hold on to a step by its name follow when it is renamed. What the mates work out by themselves is no Undo step. Enter adds the mate, Tab goes to the next box and then to Add
- The other configurations of an assembly keep the size of a part when that part gets its first own configuration. Swapping a part says that it counts for all of them
- Removing a component says which mates and copies went with it. At the end of a limit a component still counts as free. Neighbours in a section get different hatching
- Turning a crank takes everything along that is mated to it, whichever mate came first, and slides nothing along its shaft. A mate that stops it is named
- Auto Dimension on an assembly: over all, main axes, distances between them and the fastening holes. Sheets fill better, and notes and balloons keep clear of sizes
- A tube can be placed by its middle. A part in separate pieces is told at every rebuild. Commands: `hide(components, on)`, and `view` with `hide` or `only`
- Bent parts can be shown laid flat on a drawing, with bend lines, notes and a bend table
- Phone: Insert part asks what to put in, the Move bar stays while the tool is on, and an arrow follows the finger to the end

## 41.1
- The stress check gave far too low numbers for parts drawn in inches: their size was taken into millimetres twice. Parts in millimetres were right

## 41
- Repair: a list of the edges, faces, mates and drawing sizes that lost their place after a change, with the nearest match, picking again, or leaving it out. Steps after a step that is switched off wait instead of failing
- Holes and cuts through several components of an assembly: clearance holes with counterbore or countersink in the first part and a thread in the last, or the shape of a component cut out of the others with a gap. They follow the parts, or stay in them, and can become real steps of the parts
- Full round, axis, coordinate system (with export and centre of mass measured from it), coating thickness, moving or copying a hole or boss, holes and honeycomb over a whole face
- Draft from half way up or from a height, both ways; where a flange stands; butt joints and the line along a side or corner of a frame section; mirror about a face that is tapped
- Own properties for parts, as columns of the parts list and boxes in the title block, with sizes and mass filled in
- Saved looks, and colours by material or by mass
- Commands for all of the assembly cuts. Thread names are read the way people write them (Tr14×2, M8 × 1); a pitch the tables lack is built from its name
- Fixed: a part made only of triangles crashed the Part tab; unknown words in a component were not reported; older mates written as words under mov and fix were dropped; a long project name was cut without a sign; on a phone the model no longer hides behind the row of view buttons, and moves up when a card comes over it
- From three test runs by hand on PC and phone: Undo no longer gets stuck after a mate; a size typed while one configuration is open counts for that one (or choose All); configurations that follow another one come along from the size table; the two assembly hole commands work on the PC; the picture always shows where the parts stand; interference marks go away when parts move; Play turns back where another mate stops it; a nut can be pulled along its screw; the chosen component stands out; Mirror, Axis and Plane ask for their face at once and take only flat faces; sketches show and can be tapped while a loft is made; a thickness that works is proposed when a shell fails; on the phone a tap on a size puts the cursor into its box, and the list shows your own steps first
- A new Fillet, Draft, Move face and the like starts with no picks: it used to start with the edges of the one before. A thread on the outside of a tube leaves the bore, a cross hole or a keyway as they are; it used to fill them
- From Gemini's test of version 40: the stress check refuses a part it cannot fill to 97 %; gear trains refuse a minus sign; a hole with its own diameter keeps it; Tr16×4 and other pairs without a table say so in place of an error; best fit ends with least squares, so a block 0.3 mm too tall reads 0.15 and 0.15; configurations are a tab on the phone; the `turn` command turns a nut, a gear or a hinge and everything mated to it

## 40
- Compare: lay a part over another part, a STEP or STL file, or an earlier project. Colour map with the distance at every point, average, RMS, 95 % and largest. As they are, middle on middle, or best fit (28)
- Turn into steps: an imported solid becomes outlines, pockets, holes, turned shapes, rounds and chamfers with named sizes. It says how much came back (27)
- Screw and nut, and gear trains, made in one go with their mates, with the sums and warnings shown first (20)
- Holes: stepped holes, own drill size, thread depth as 2 × diameter, thread class, countersink under the head and on the far side
- Saved settings for holes, threads, rounds, patterns and more
- Configurations: one can follow another, casting and machined in one step, new steps can stay out of the others, one size can differ per configuration
- Show and hide: X, Y and Z axes, grid, centre of mass, single planes and single sketches, planes in the assembly, hide all and bring back
- Starting values for printer fits, and a note on how far flat pieces lie inside a true circle (19)
- `tests/`: checks that anyone can run (`node tests/run.mjs`)
- Fixed: sketches made from a ready-made shape did not show with Show sketches; Move face now tries its other way before it gives up

## 39
- Several components at once, component patterns in two directions with copies left out, mirror, copy with mates, gaps between parts, known weights, reference parts, one side panel for every tool

## 38
- Own size per picked edge and wall, separate bodies, sweeps along edges and sketches, lofts through many sections, sketches used by several steps, holes on sketch points

## 37
- Sketch tools: trim, extend, patterns, mirror about any line, open shapes, points, near and far side of circles, sizes typed while drawing

## 36
- Drawings: a side panel for every kind of view, note, symbol and table

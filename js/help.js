// Counters FC: everything a player needs to know, shown on the Help screen.
// Keep this in step with the game's rules in main.js and engine.js.

export const HELP = [
  {
    id: 'app', title: 'Get the app',
    html: `
<h3>Put Counters FC on your phone</h3>
<p>Counters FC can live on your home screen like any other app. It opens full screen, sideways, with no browser bar.</p>
<div id="helpInstallBox"></div>
<h4>iPhone or iPad</h4>
<ol>
  <li>Open <b>counters-fc.vercel.app</b> in <b>Safari</b> (on iPhone this only works from Safari).</li>
  <li>Tap the <b>Share</b> button (the square with an arrow pointing up).</li>
  <li>Scroll down and tap <b>Add to Home Screen</b>, then tap <b>Add</b>.</li>
  <li>Open Counters FC from the gold FC icon on your home screen.</li>
</ol>
<h4>Android</h4>
<ol>
  <li>Open <b>counters-fc.vercel.app</b> in <b>Chrome</b>.</li>
  <li>Tap <b>Get the app</b> on the front page, then <b>Install</b>.</li>
  <li>If no box appears, open Chrome's menu (the three dots at the top right) and tap <b>Install app</b> or <b>Add to Home screen</b>.</li>
</ol>
<h4>Good to know</h4>
<ul>
  <li>The app works <b>without internet</b> against the computer and with two players on one phone. Online play, logging in and saving results need internet.</li>
  <li>Updates arrive by themselves whenever you open the app with internet. Nothing to download again.</li>
</ul>`
  },
  {
    id: 'play', title: 'How to play',
    html: `
<h3>The basics</h3>
<p>Each team has 11 bottle-top counters and a ball. You take turns. On your turn you make <b>one press</b>: flick one of your counters into the ball.</p>
<ol>
  <li><b>Choose a counter.</b> Tap one of your own counters. A ring shows which one is chosen.</li>
  <li><b>Aim.</b> Drag on the pitch. The dotted line shows where your counter will travel.</li>
  <li><b>Curve (optional).</b> Move the curve slider left or right to bend the ball. A goal from a well-bent shot is a <b>Perfect Curve</b>.</li>
  <li><b>Pull the lever.</b> Pull the spring down on the right side of the screen and let go. The further you pull, the harder the press. Half a pull is about half power.</li>
  <li><b>Changed your mind?</b> Push the lever back to the top before letting go and nothing happens.</li>
</ol>
<h4>Turn clock</h4>
<p>You have <b>30 seconds</b> for each turn. If the time runs out, the other team gets <b>2 presses</b>.</p>
<h4>Scoring</h4>
<p>Get the ball over the goal line between the posts. After a goal you see a replay, then the team that conceded kicks off.</p>
<h4>Keepers</h4>
<p>Keepers dive by themselves once a shot comes into their penalty box. They save some and miss some. Shots towards the corners are the hardest to stop.</p>`
  },
  {
    id: 'rules', title: 'Rules',
    html: `
<h3>Fouls</h3>
<ul>
  <li><b>Contact foul:</b> your pressed counter hits an opponent before it touches the ball. The other team gets <b>2 presses</b>.</li>
  <li><b>Foul inside your own penalty box:</b> a <b>penalty</b> to the other team.</li>
  <li><b>Foul in the fouled team's attacking third:</b> a <b>free kick</b>. A wall of 3 defenders lines up and the nearest attacker stands behind the ball to take it.</li>
</ul>
<h3>Three fouls in a half</h3>
<p>Every foul counts. A team's <b>third foul in a half</b> gives the other team a <b>penalty</b>, and the counter that made it is booked:</p>
<ul>
  <li><b>First half:</b> a yellow card. A second yellow is a red card.</li>
  <li><b>Second half:</b> a red card. A sent-off counter leaves the pitch for the rest of the match.</li>
  <li>Keepers never get cards.</li>
</ul>
<p>The foul count goes back to zero after each penalty and at half time.</p>
<h3>Ball over the goal line</h3>
<ul>
  <li><b>Knocked over your own goal line</b> (wide of the goal) by your team: it bounces back into play. There are no corner kicks.</li>
  <li><b>Knocked wide by the attacking team:</b> a <b>goal kick</b> to the defending team. Only the keeper takes it, and everyone else stays where they are.</li>
  <li>At a goal kick you can <b>drag the keeper and the ball</b> anywhere inside the 6-yard box before you press. Counters standing in that penalty box move out to its edge.</li>
</ul>
<h3>Edges of the pitch</h3>
<p>Counters and the ball bounce off the sides of the pitch and keep playing.</p>
<h3>Kick-off</h3>
<p>At every kick-off, the number 9 stands on the far side of the ball and must <b>pass it back</b> into his own half. After that, normal play.</p>
<h3>After a missed penalty</h3>
<p>If a penalty in a match is saved or missed, it is a goal kick and both teams go back to a mixed-up version of their formation, with space in the penalty boxes.</p>`
  },
  {
    id: 'pens', title: 'Penalties',
    html: `
<h3>Taking a penalty</h3>
<ol>
  <li>The shooter picks a spot: <b>Left</b>, <b>Middle</b> or <b>Right</b>.</li>
  <li>The keeper picks a dive: <b>Dive left</b>, <b>Stay middle</b> or <b>Dive right</b>.</li>
  <li>The shooter <b>pulls the lever</b> to kick. The ball is only kicked when the lever is pulled.</li>
</ol>
<ul>
  <li>Keeper and ball in the <b>same spot</b>: saved.</li>
  <li>Different spots: <b>goal</b>.</li>
  <li>Pull <b>into the red</b> and the ball flies over the bar.</li>
</ul>
<h4>Who chooses when</h4>
<ul>
  <li><b>Online:</b> both players choose at the same time on their own phones, without seeing each other's choice. The kick happens once the shooter has pulled and the keeper has chosen.</li>
  <li><b>Two players on one phone:</b> the shooter chooses first, then the game asks you to pass the phone so the keeper can choose in secret.</li>
  <li><b>Against the computer:</b> it chooses in secret. You choose your spot or your dive.</li>
</ul>
<p>Each choice has <b>10 seconds</b>. If time runs out, the game picks for you.</p>
<h4>Penalty takers</h4>
<p>Every counter takes a turn in a random order before anyone kicks a second time. The keeper goes last.</p>`
  },
  {
    id: 'modes', title: 'Game modes',
    html: `
<h3>Dining Hall Match</h3>
<p>Two players on one phone, taking turns. The classic.</p>
<h3>Vs Computer</h3>
<ul>
  <li><b>Beginner:</b> a relaxed opponent that makes mistakes.</li>
  <li><b>Amateur:</b> a fair, normal opponent.</li>
  <li><b>Professional:</b> very strong. It plans ahead and thinks about your reply.</li>
</ul>
<p>The computer's keeper is also as good as its level.</p>
<h3>Online Play</h3>
<p>Play a friend anywhere on their own phone with a 5-letter code. See the <b>Online play</b> section.</p>
<h3>Penalty Shootout</h3>
<p>Straight to penalties against the computer: five kicks each, then sudden death. You shoot, and you dive when it shoots.</p>
<h3>Match settings</h3>
<ul>
  <li><b>Timed:</b> 3, 5 or 10 minutes <b>each half</b>.</li>
  <li><b>First to:</b> first team to 3, 5 or 10 goals wins (with the same time limit per half).</li>
  <li><b>Stadium and weather:</b> Day, Night, Harmattan or Rain.</li>
  <li><b>Team colours and formation.</b> The match preview shows your lineup, and you can change the formation there.</li>
</ul>
<h3>Leaving early</h3>
<p>Against the computer, leaving a match before full time counts as a <b>3-0 loss</b> on your record (when you are logged in).</p>
<h3>When it ends level</h3>
<p>You choose a <b>penalty shootout</b> or <b>end as a draw</b>. Online, both players vote. If you disagree, a short countdown picks one at random.</p>`
  },
  {
    id: 'online', title: 'Online play',
    html: `
<h3>Play a friend online</h3>
<ol>
  <li>Both players need an account and must be logged in.</li>
  <li>One player taps <b>Online Play</b>, then <b>Create match</b>, and shares the <b>5-letter code</b>.</li>
  <li>The other taps <b>Online Play</b>, types the code and taps <b>Join</b>.</li>
</ol>
<h3>Home and away</h3>
<ul>
  <li>The player who created the match is the <b>home team</b>. They choose the stadium, the time, the weather, the colours and their own formation.</li>
  <li>The player who joined is the <b>away team</b>. They see everything the home team chooses as it happens, pick their <b>own formation</b>, then tap <b>READY</b>.</li>
  <li>The home team can kick off once the away team is ready.</li>
  <li>Settings like lever sensitivity and sound are your own and stay on your phone.</li>
</ul>
<h3>During the match</h3>
<ul>
  <li>Your own press starts moving on your phone at once. Both phones always end each move in exactly the same places.</li>
  <li>If your connection drops for a moment or you switch apps, the game catches up by itself when you come back.</li>
</ul>
<h3>Pausing</h3>
<ul>
  <li>You can pause only <b>on your own turn</b>, and only <b>once in each half</b> (two pauses in a match).</li>
  <li>A pause lasts up to <b>20 seconds</b>. Tap RESUME to carry on sooner, or the game carries on by itself.</li>
  <li>Your turn clock stands still during the pause and continues from where it stopped.</li>
  <li>When the other player pauses, you see a countdown until play carries on.</li>
</ul>
<h3>Leaving a match</h3>
<ul>
  <li>Either player can leave at any time: from the match preview with <b>Leave</b>, or during play from the pause button, then <b>Leave match</b>.</li>
  <li>Leaving during a match is a <b>forfeit</b>: the other player wins <b>3-0</b> (or by the real score if they were already further ahead), and it is saved to both records.</li>
  <li>If a connection drops, the game waits up to <b>30 seconds</b> for that player to come back before it counts as leaving.</li>
</ul>
<h3>After the match</h3>
<ul>
  <li>The result is saved to both accounts, including your <b>head-to-head</b> record against that friend.</li>
  <li>Tap <b>REMATCH</b>. When both players have tapped it, a new match starts with the same settings.</li>
</ul>`
  },
  {
    id: 'levels', title: 'Levels & designs',
    html: `
<h3>XP and levels</h3>
<p>Every match earns XP for goals, assists, shots on target, saves, Perfect Curves, clean sheets, wins and Man of the Match. When you are logged in, your team's XP is added to your player level, from <b>level 1 to level 100</b>.</p>
<table class="helptable">
  <tr><th>Rank</th><th>Levels</th></tr>
  <tr><td>Rookie</td><td>1 to 9</td></tr>
  <tr><td>Amateur</td><td>10 to 24</td></tr>
  <tr><td>Semi-Pro</td><td>25 to 39</td></tr>
  <tr><td>Pro</td><td>40 to 59</td></tr>
  <tr><td>Star</td><td>60 to 79</td></tr>
  <tr><td>Superstar</td><td>80 to 99</td></tr>
  <tr><td>Legend</td><td>100</td></tr>
</table>
<h3>Counter designs</h3>
<p>New designs for your counters unlock as you level up. Choose yours on your profile (tap your name at the top of the front page).</p>
<table class="helptable">
  <tr><th>Design</th><th>Unlocks at</th></tr>
  <tr><td>Classic</td><td>Level 1</td></tr>
  <tr><td>Stripes</td><td>Level 5</td></tr>
  <tr><td>My avatar (your avatar on every counter)</td><td>Level 10</td></tr>
  <tr><td>Kente</td><td>Level 20</td></tr>
  <tr><td>Gold</td><td>Level 35</td></tr>
  <tr><td>Chrome</td><td>Level 50</td></tr>
  <tr><td>Galaxy</td><td>Level 75</td></tr>
  <tr><td>Legend</td><td>Level 100</td></tr>
</table>
<p>Every design keeps a ring of your team colour, so the teams are always easy to tell apart. Online, your friend sees your design.</p>`
  },
  {
    id: 'account', title: 'Your account',
    html: `
<h3>Sign up</h3>
<p>Tap <b>Log in</b> on the front page, then <b>Sign up</b>. Enter your email, a password (at least 8 characters), a <b>game name</b> other players will see, and pick an avatar. You are logged in straight away.</p>
<h3>Log in</h3>
<p>Use your <b>email or your game name</b>, plus your password. The eye button shows what you typed.</p>
<h3>Avatars</h3>
<p>Choose a Ghanaian legend (Kweku Ananse, Yaa Asantewaa, Okomfo Anokye, Togbe Agokoli, Osei Tutu) or an Adinkra symbol. You can change it any time on your profile.</p>
<h3>Your profile</h3>
<ul>
  <li>Tap your name at the top of the front page.</li>
  <li>See your level, XP, wins, draws and losses (online and against the computer) and your last matches.</li>
  <li>Change your avatar and counter design.</li>
</ul>
<h3>Without an account</h3>
<p>You can play against the computer or with two players on one phone without an account, but results and XP are not saved, and online play needs an account.</p>`
  },
  {
    id: 'settings', title: 'Settings & tips',
    html: `
<h3>Settings</h3>
<ul>
  <li><b>Presser sensitivity:</b> how far you must pull the lever for full power. Low is gentle, high is sharp.</li>
  <li><b>Show aim line</b> and <b>Vibrate on press</b>.</li>
  <li><b>Sound effects</b> volume and <b>Crowd noise</b>.</li>
</ul>
<p>Open Settings from the gear on the front page, or from the pause button during a match.</p>
<h3>Tips</h3>
<ul>
  <li>Hit the ball first. Touching an opponent first is a foul.</li>
  <li>Watch your foul count at the top: the third foul in a half is a penalty.</li>
  <li>Aim for the corners of the goal. Keepers struggle to reach them.</li>
  <li>A soft press near your own box is safer than a hard one.</li>
  <li>At a goal kick, drag the ball to one side of the 6-yard box to open a better angle.</li>
</ul>`
  }
];

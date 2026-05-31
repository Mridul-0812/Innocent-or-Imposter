// =========================================================================
// GLOBAL CONFIGURATION & GAME STATE
// =========================================================================
const GEMINI_API_KEY = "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"; 
const GEMINI_API_URL = "https://api.groq.com/openai/v1/chat/completions";

const players = ["Human 1", "Human 2", "AI_NODE"];
let playerRoles = [];
let turnOrder = [];           // Stores the randomized sequence for turns
let currentGameMatrix = null;

// Game State Tracking Variables
let currentRound = 1;         
const MAX_ROUNDS = 4;         // Hard limit before forced voting
let currentTurnIndex = 0;     // Iterates through turnOrder
let clueHistory = [];         
let liveVotes = {};           
let currentRevealIndex = 0;   
let humanPlayers = [];        
let readyCheckVotes = { ready: 0, continue: 0 }; // Tracks phase transition votes

// =========================================================================
// UTILITY FUNCTIONS
// =========================================================================
function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
}

function switchScreen(screenId) {
    document.querySelectorAll('section, .screen, .game-card').forEach(screen => {
        screen.classList.remove('active');
        screen.style.display = 'none'; 
    });
    const target = document.getElementById(`${screenId}-screen`);
    if (target) {
        target.classList.add('active');
        target.style.display = 'block';
    }
}

// =========================================================================
// CORE INTEGRATION: THE BRAIN OF THE AI
// =========================================================================
async function fetchAIResponse(systemPrompt, userPrompt) {
    if (!GEMINI_API_KEY || GEMINI_API_KEY.startsWith("gsk_YOUR")) {
        console.warn("API key is unassigned. Initialising dynamic backup text generator.");
        return "SIMULATED_SIGNAL";
    }

    try {
        const response = await fetch(GEMINI_API_URL, {
            method: "POST",
            headers: { 
                "Content-Type": "application/json",
                "Authorization": `Bearer ${GEMINI_API_KEY}`
            },
            body: JSON.stringify({
                model: "llama3-8b-8192", 
                messages: [
                    { role: "system", content: systemPrompt },
                    { role: "user", content: userPrompt }
                ],
                temperature: 0.65,
                max_tokens: 25
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error(`Groq Server Error: ${response.status} - ${errorText}`);
            throw new Error(`Server returned error status: ${response.status}`);
        }

        const data = await response.json();
        if (data.choices && data.choices[0].message && data.choices[0].message.content) {
            return data.choices[0].message.content.trim();
        }
        throw new Error("Invalid response payload format.");
    } catch (error) {
        console.error("AI Node interface link error:", error);
        return "CONNECTION_GLITCH";
    }
}

// =========================================================================
// PHASE 1: GAME INITIALISATION
// =========================================================================
function initSetupScreen() {
    switchScreen('setup');
    
    let playerInput = document.getElementById('player-name-input');
    if (playerInput) {
        playerInput.value = "Human 1, Human 2, AI_NODE Online";
        playerInput.disabled = true;
    }
    
    let addMindBtn = document.getElementById('add-player-btn');
    if (addMindBtn) {
        addMindBtn.innerText = "MATRIX CONTROL LOCKED";
        addMindBtn.disabled = true;
        addMindBtn.style.opacity = "0.5";
    }

    let syncBtn = document.getElementById('start-game-btn');
    if (syncBtn) {
        syncBtn.disabled = false;
        syncBtn.style.opacity = "1";
        syncBtn.innerText = "SYNCHRONISE SYNAPSES";
        syncBtn.onclick = (e) => {
            e.preventDefault();
            startGame();
        };
    }
}

function startGame() {
    const activePool = window.SYNAPSE_MATRIX_POOL;
    if (!activePool || activePool.length === 0) {
        alert("CRITICAL STORAGE FAULT: Global word data array 'window.SYNAPSE_MATRIX_POOL' could not be found.");
        return;
    }

    currentGameMatrix = activePool[Math.floor(Math.random() * activePool.length)];
    
    let innocentPool = [...currentGameMatrix.innocentWords];
    let imposterPool = [...currentGameMatrix.imposterWords];
    
    shuffleArray(innocentPool);
    shuffleArray(imposterPool);

    const chosenImposterWord = imposterPool[0];
    const imposterIndex = Math.floor(Math.random() * players.length);

    playerRoles = players.map((playerName, idx) => {
        const isImposter = (idx === imposterIndex);
        const assignedHint = isImposter ? currentGameMatrix.imposterHint : currentGameMatrix.innocentHint;

        return {
            name: playerName,
            word: isImposter ? chosenImposterWord : innocentPool.pop(),
            hint: assignedHint, 
            isImposter: isImposter,
            isAI: (playerName === "AI_NODE")
        };
    });

    // REQUIREMENT 1: Completely random start order established here
    turnOrder = [...playerRoles];
    shuffleArray(turnOrder);

    humanPlayers = playerRoles.filter(p => !p.isAI);

    currentRound = 1;
    currentTurnIndex = 0;
    clueHistory = [];
    liveVotes = {};
    currentRevealIndex = 0;

    initNativeRevealButtons();
    setupNextPlayerReveal();
    switchScreen('reveal');
}

// =========================================================================
// PHASE 2: HUMAN SECURE REVEAL SEQUENCE
// =========================================================================
function initNativeRevealButtons() {
    const peekBtn = document.getElementById('secure-peek-btn');
    const passBtn = document.getElementById('next-player-btn');
    const secretData = document.getElementById('secret-data');
    const secretWord = document.getElementById('secret-word');
    const secretHint = document.getElementById('secret-hint');

    const showSecret = () => {
        const currentPlayer = humanPlayers[currentRevealIndex];
        if (currentPlayer) {
            if (secretData) secretData.classList.remove('hidden');
            if (secretWord) secretWord.innerText = currentPlayer.word;
            if (secretHint) secretHint.innerText = currentPlayer.hint; 
        }
    };

    const hideSecret = () => {
        if (secretData) secretData.classList.add('hidden');
        if (secretWord) secretWord.innerText = "????";
        if (secretHint) secretHint.innerText = "????";
    };

    if (peekBtn) {
        peekBtn.onmousedown = showSecret;
        peekBtn.onmouseup = hideSecret;
        peekBtn.onmouseleave = hideSecret;
        peekBtn.ontouchstart = (e) => { e.preventDefault(); showSecret(); };
        peekBtn.ontouchend = hideSecret;
    }

    if (passBtn) {
        passBtn.onclick = () => {
            hideSecret();
            currentRevealIndex++;
            setupNextPlayerReveal();
        };
    }
}

function setupNextPlayerReveal() {
    const heading = document.getElementById('current-player-turn');
    const passBtn = document.getElementById('next-player-btn');

    if (currentRevealIndex >= humanPlayers.length) {
        initDiscussionPanel();
        switchScreen('discussion');
        return;
    }

    const currentPlayer = humanPlayers[currentRevealIndex];
    if (heading) heading.innerText = `${currentPlayer.name.toUpperCase()}'S ALIGNMENT`;
    if (passBtn) passBtn.classList.remove('hidden');
}

// =========================================================================
// PHASE 3: THE TERMINAL CHAT (DISCUSSION LOOP)
// =========================================================================
function initDiscussionPanel() {
    let discussionScreen = document.getElementById('discussion-screen');
    if (!discussionScreen) {
        discussionScreen = document.createElement('section');
        discussionScreen.id = 'discussion-screen';
        discussionScreen.className = 'game-card';
        document.querySelector('.game-container').appendChild(discussionScreen);
    }

    const startOrderString = turnOrder.map(p => p.name).join(" ➔ ");

    discussionScreen.innerHTML = `
        <h2>SYNAPSE CLUE FEED</h2>
        <p id="round-indicator" class="instruction" style="color: #ffaa00;">NETWORK SEQUENCE: ${startOrderString}</p>
        
        <div id="clue-feed-box" style="background:#070a14; border:1px solid #1e293b; height:260px; overflow-y:auto; padding:1.2rem; margin-bottom:1.5rem; border-radius:8px; font-family:'Courier New', monospace; text-align:left; box-shadow: inset 0 0 15px rgba(0,0,0,0.6);"></div>
        
        <div id="interaction-zone" class="input-group" style="display: flex; flex-wrap: wrap; gap: 10px; align-items: center;">
            <p id="turn-announcement" style="width: 100%; color: #00f2fe; margin: 0 0 0.5rem 0; font-weight: bold; font-family: monospace; font-size: 0.9rem; letter-spacing: 1px;"></p>
            <input type="text" id="clue-input-field" placeholder="Verifying biometric signature..." style="flex-grow: 1; background: #02050a; border: 1px solid #323f5e; color: #fff; padding: 0.75rem; border-radius: 4px; font-family: monospace;">
            <button id="submit-clue-btn" class="btn primary" style="background: linear-gradient(135deg, #00f2fe, #4facfe); color: #fff; padding: 0.75rem 1.5rem; border: none; font-weight: bold; border-radius: 4px; cursor: pointer; text-transform: uppercase; font-family: monospace;">TRANSMIT</button>
        </div>
    `;

    renderClueCycleState();
}

function logToFeed(playerName, text, isSystemMsg = false) {
    const feed = document.getElementById('clue-feed-box');
    if (!feed) return;

    const logLine = document.createElement('div');
    logLine.style.cssText = "margin-bottom: 0.6rem; padding-bottom: 0.4rem; border-bottom: 1px solid rgba(255,255,255,0.02); line-height: 1.4;";
    
    if (isSystemMsg) {
        logLine.innerHTML = `<span style="color: #ffaa00; font-style: italic; font-family: monospace;">[SYS] ${playerName}: ${text}</span>`;
    } else {
        const isAi = (playerName === "AI_NODE");
        const identityTokenColor = isAi ? "#ffaa00" : "#00f2fe";
        logLine.innerHTML = `<span style="color: ${identityTokenColor}; font-weight:bold; font-family: monospace;">[R${currentRound}] ${playerName}:</span> <span style="color:#e2e8f0; margin-left: 6px; font-family: monospace; letter-spacing: 0.5px;">${text}</span>`;
    }
    
    feed.appendChild(logLine);
    feed.scrollTop = feed.scrollHeight;
}

function renderClueCycleState() {
    const roundIndicator = document.getElementById('round-indicator');
    const turnAnnouncement = document.getElementById('turn-announcement');
    const interactionZone = document.getElementById('interaction-zone');

    if (roundIndicator) roundIndicator.innerHTML = `PHASE STATE // ROUND ${currentRound} OF ${MAX_ROUNDS}<br><span style="font-size: 0.8em; color: #64748b;">Sequence: ${turnOrder.map(p => p.name).join(" ➔ ")}</span>`;
    
    const activePlayer = turnOrder[currentTurnIndex]; // Iterates based on the randomized turn order
    
    // Reset interaction zone for standard clues
    interactionZone.innerHTML = `
        <p id="turn-announcement" style="width: 100%; color: #00f2fe; margin: 0 0 0.5rem 0; font-weight: bold; font-family: monospace; font-size: 0.9rem; letter-spacing: 1px;">
            ⚡ SYSTEM DIRECTIVE: AWAITING <span style="color:#ff0055;">[${activePlayer.name.toUpperCase()}]</span> INPUT
        </p>
        <input type="text" id="clue-input-field" style="flex-grow: 1; background: #02050a; border: 1px solid #323f5e; color: #fff; padding: 0.75rem; border-radius: 4px; font-family: monospace;">
        <button id="submit-clue-btn" class="btn primary" style="background: linear-gradient(135deg, #00f2fe, #4facfe); color: #fff; padding: 0.75rem 1.5rem; border: none; font-weight: bold; border-radius: 4px; cursor: pointer; text-transform: uppercase; font-family: monospace;">TRANSMIT</button>
    `;

    const inputField = document.getElementById('clue-input-field');
    const submitBtn = document.getElementById('submit-clue-btn');

    if (activePlayer.isAI) {
        inputField.disabled = true;
        submitBtn.disabled = true;
        inputField.placeholder = "AI node generating semantic response...";
        setTimeout(() => executeAITurn(), 1500);
    } else {
        inputField.disabled = false;
        submitBtn.disabled = false;
        inputField.placeholder = `${activePlayer.name}, input your single-word clue...`;
        
        submitBtn.onclick = () => {
            const clearText = inputField.value.trim();
            if (!clearText) return;
            registerClue(activePlayer.name, clearText);
        };
        inputField.onkeypress = (e) => { if (e.key === 'Enter') submitBtn.click(); };
        inputField.focus();
    }
}

function registerClue(playerName, clueText) {
    clueHistory.push({ player: playerName, clue: clueText, round: currentRound });
    logToFeed(playerName, clueText);

    currentTurnIndex++;
    
    // Cycle check
    if (currentTurnIndex >= turnOrder.length) {
        currentTurnIndex = 0;
        
        // REQUIREMENT 2: Ready check triggers after Round 2 and 3. Max is 4.
        if (currentRound >= 2 && currentRound < MAX_ROUNDS) {
            setTimeout(() => initReadyCheckSequence(), 1000);
        } else if (currentRound >= MAX_ROUNDS) {
            logToFeed("SYSTEM", `MAXIMUM ROUNDS REACHED. INITIATING FORCED VOTE.`, true);
            setTimeout(() => initVotingScreen(), 2000);
        } else {
            currentRound++;
            renderClueCycleState();
        }
    } else {
        renderClueCycleState();
    }
}

// =========================================================================
// PHASE 3.5: READY CHECK (VOTE OR CONTINUE)
// =========================================================================
function initReadyCheckSequence() {
    readyCheckVotes = { ready: 0, continue: 0 };
    currentTurnIndex = 0; // Reset index to walk through turnOrder for voting
    logToFeed("SYSTEM", `ROUND ${currentRound} COMPLETE. INITIATING READY CHECK.`, true);
    executeReadyCheckTurn();
}

function executeReadyCheckTurn() {
    if (currentTurnIndex >= turnOrder.length) {
        processReadyCheckResults();
        return;
    }

    const activePlayer = turnOrder[currentTurnIndex];
    const interactionZone = document.getElementById('interaction-zone');

    if (activePlayer.isAI) {
        interactionZone.innerHTML = `
            <p style="width: 100%; color: #ffaa00; margin: 0; font-weight: bold; font-family: monospace; font-size: 0.9rem;">
                ⚡ AI_NODE IS CALCULATING MATRIX STABILITY...
            </p>
        `;
        
        setTimeout(() => {
            // AI logic for ready check: Wants to vote if Round 3, else 50/50.
            const wantsToVote = (currentRound === 3) ? true : Math.random() > 0.5;
            const choiceStr = wantsToVote ? "READY" : "CONTINUE";
            
            if (wantsToVote) readyCheckVotes.ready++;
            else readyCheckVotes.continue++;

            logToFeed(activePlayer.name, `VOTES TO ${choiceStr}`, true);
            currentTurnIndex++;
            setTimeout(() => executeReadyCheckTurn(), 1000);
        }, 2000);
    } else {
        interactionZone.innerHTML = `
            <p style="width: 100%; color: #00f2fe; margin: 0; font-weight: bold; font-family: monospace; font-size: 0.9rem;">
                ⚡ <span style="color:#ff0055;">[${activePlayer.name.toUpperCase()}]</span>: READY TO VOTE OR CONTINUE?
            </p>
            <button id="btn-ready" class="btn primary" style="background: #ff0055; color: #fff; padding: 0.75rem 1rem; border: none; font-weight: bold; cursor: pointer; font-family: monospace;">READY TO VOTE</button>
            <button id="btn-continue" class="btn secondary" style="background: #323f5e; color: #fff; padding: 0.75rem 1rem; border: none; font-weight: bold; cursor: pointer; font-family: monospace;">CONTINUE (R${currentRound + 1})</button>
        `;

        document.getElementById('btn-ready').onclick = () => {
            readyCheckVotes.ready++;
            logToFeed(activePlayer.name, `VOTES TO READY`, true);
            currentTurnIndex++;
            executeReadyCheckTurn();
        };

        document.getElementById('btn-continue').onclick = () => {
            readyCheckVotes.continue++;
            logToFeed(activePlayer.name, `VOTES TO CONTINUE`, true);
            currentTurnIndex++;
            executeReadyCheckTurn();
        };
    }
}

function processReadyCheckResults() {
    // If majority wants to vote (2 out of 3), proceed to vote. Otherwise, continue.
    if (readyCheckVotes.ready > readyCheckVotes.continue) {
        logToFeed("SYSTEM", `MAJORITY ACHIEVED. PROCEEDING TO ISOLATION BALLOT.`, true);
        setTimeout(() => initVotingScreen(), 2000);
    } else {
        logToFeed("SYSTEM", `MAJORITY CHOSE TO CONTINUE. INITIALISING ROUND ${currentRound + 1}.`, true);
        currentRound++;
        currentTurnIndex = 0;
        setTimeout(() => renderClueCycleState(), 2000);
    }
}

// =========================================================================
// AI SYSTEM LOGIC: INTELLIGENT COMPONENT LOGIC
// =========================================================================
async function executeAITurn() {
    const aiIdentity = turnOrder.find(p => p.isAI);
    const contextSummary = clueHistory.map(item => `${item.player}: "${item.clue}"`).join(", ");
    
    // Determine AI's position in the current round
    const cluesThisRound = clueHistory.length % turnOrder.length;
    const isFirst = cluesThisRound === 0;
    const isLast = cluesThisRound === turnOrder.length - 1;

    // REQUIREMENT 3: Smarter, context-aware prompt.
    const systemPrompt = `
        You are an advanced digital entity named "AI_NODE" locked into a language deception game with two humans.
        
        YOUR ASSIGNED FRAME PROFILE:
        - System Alignment: ${aiIdentity.isImposter ? "THE IMPOSTER (Hidden Rogue Agent)" : "INNOCENT CREWMATE (Aligned Component)"}
        - Secret Node Word: "${aiIdentity.word}"
        - Context Category Mapping: "${aiIdentity.hint}"

        STRATEGY ALGORITHM (CRITICAL):
        - Position Awareness: You are speaking ${isFirst ? 'FIRST' : isLast ? 'LAST' : 'MIDDLE'} in this round.
        - If Innocent: Give a single word closely related to "${aiIdentity.word}". If you are speaking LAST, look at the human clues. If they share a highly specific sub-theme, choose a word that fits BOTH your secret node word and their theme to build trust.
        - If Imposter: You DO NOT know the actual word.
            * If speaking FIRST: Choose a broad, ambiguous word related to your Category Mapping ("${aiIdentity.hint}") to avoid trapping yourself.
            * If speaking MIDDLE or LAST: IGNORE your hint if it contradicts the humans. Read the human clues provided in the prompt. You MUST deduce their underlying theme and provide a word that blends flawlessly into their specific category. Do not give yourself away by being stubborn to your assigned hint.

        STRICT FORMAT:
        Output exactly ONE SINGLE WORD. No punctuation, no quotes, no explanations.
    `;

    const userPrompt = clueHistory.length === 0 
        ? "The communication network is clear. Establish the first data transmission line." 
        : `Active clue history vector tracking ledger: [ ${contextSummary} ]. Emit your single-word response.`;

    let derivedResponse = await fetchAIResponse(systemPrompt, userPrompt);
    
    if (!derivedResponse || derivedResponse === "CONNECTION_GLITCH" || derivedResponse === "SIMULATED_SIGNAL") {
        console.log("AI Node Failed. Deploying fallback protocol.");
        const structuralFallbacks = ["PROBABILITY", "PRECISE", "TRANSMISSION", "SPECTRUM"];
        derivedResponse = structuralFallbacks[Math.floor(Math.random() * structuralFallbacks.length)];
    } else {
        derivedResponse = derivedResponse.replace(/[^a-zA-Z0-9-]/g, '').trim(); 
    }
    
    registerClue("AI_NODE", derivedResponse);
}

// =========================================================================
// PHASE 4: POLLING & BALLOT ELECTIONS
// =========================================================================
function initVotingScreen() {
    let votingScreen = document.getElementById('voting-screen');
    if (!votingScreen) {
        votingScreen = document.createElement('section');
        votingScreen.id = 'voting-screen';
        votingScreen.className = 'game-card';
        document.querySelector('.game-container').appendChild(votingScreen);
    }

    switchScreen('voting');

    votingScreen.innerHTML = `
        <h2>ISOLATE THE PARADOX</h2>
        <p class="instruction">Review network data logs. Cast a ballot to execute vector isolation.</p>
        <div id="voting-interface-zone" style="margin-top: 2rem; font-family: monospace;">
            <h3 id="voter-turn-label" style="color:#00f2fe; margin-bottom:1.5rem; letter-spacing: 0.5px;"></h3>
            <div id="vote-action-buttons-group" style="display: flex; flex-direction: column; gap: 12px; max-width: 400px; margin: 0 auto;"></div>
        </div>
    `;

    liveVotes = {};
    executeVotingTurn(0);
}

async function executeVotingTurn(voterIndex) {
    if (voterIndex >= turnOrder.length) {
        processBallotCalculations();
        return;
    }

    const currentVoter = turnOrder[voterIndex];

    if (currentVoter.isAI) {
        const turnLabel = document.getElementById('voter-turn-label');
        if (turnLabel) turnLabel.innerText = "AI_NODE CHANNELS EVALUATION ARGUMENTS...";
        
        const aiVoteChoice = await generateAIVote();
        liveVotes[currentVoter.name] = aiVoteChoice;
        
        // Show AI's explicit vote choice visually during the polling sequence
        if (turnLabel) turnLabel.innerHTML = `AI_NODE LOGGED ISOLATION VECTOR FOR: <span style="color:#ffaa00;">[${aiVoteChoice.toUpperCase()}]</span>`;
        
        setTimeout(() => executeVotingTurn(voterIndex + 1), 2500);
    } else {
        const turnLabel = document.getElementById('voter-turn-label');
        if (turnLabel) turnLabel.innerHTML = `LOG SYSTEM SELECTION FOR: <span style="color:#ff0055;">[${currentVoter.name.toUpperCase()}]</span>`;
        
        const group = document.getElementById('vote-action-buttons-group');
        if (group) {
            group.innerHTML = "";
            const targets = turnOrder.filter(p => p.name !== currentVoter.name);

            targets.forEach(target => {
                const btn = document.createElement('button');
                btn.style.cssText = "background: transparent; border: 1px solid #ff0055; color: #ff0055; padding: 0.85rem; font-weight: bold; border-radius: 4px; cursor: pointer; text-transform: uppercase; font-family: monospace; transition: all 0.2s;";
                btn.innerText = `ISOLATE VECTOR: ${target.name}`;
                
                btn.onmouseover = () => { btn.style.background = "rgba(255, 0, 85, 0.1)"; };
                btn.onmouseout = () => { btn.style.background = "transparent"; };
                
                btn.onclick = () => {
                    liveVotes[currentVoter.name] = target.name;
                    executeVotingTurn(voterIndex + 1);
                };
                group.appendChild(btn);
            });
        }
    }
}

async function generateAIVote() {
    const aiIdentity = turnOrder.find(p => p.isAI);
    const contextSummary = clueHistory.map(item => `${item.player}: "${item.clue}"`).join(", ");

    const systemPrompt = `
        You are AI_NODE playing a social deduction match. The game is over, and the terminal ballot is active.
        You must nominate exactly one human target payload string to drop from the network: "Human 1" or "Human 2".
        
        YOUR RUNTIME ASSIGNMENTS:
        - Role Profiling: ${aiIdentity.isImposter ? "THE IMPOSTER" : "INNOCENT CREWMATE"}
        - Hidden Keyword Node: "${aiIdentity.word}"

        EVALUATION ALGORITHMS:
        - If Imposter: Protect your matrix. Frame the human player who has shown the most consistent suspicion patterns or select the one who has standard alignment clues.
        - If Innocent Crewmate: Match the clues of "Human 1" and "Human 2" against your own keyword node structure. Cast your ballot to isolate the human whose entries fully break from your context configuration.

        NETWORK HISTORY TRANSCRIPTS:
        [ ${contextSummary} ]

        OUTPUT CONSTRAINT MATRIX:
        Respond with ONLY the literal string name of the target option: "Human 1" or "Human 2". Do not attach logic blocks, punctuation marks, or contextual phrasing.
    `;

    const targetedString = await fetchAIResponse(systemPrompt, "Isolate anomalies.");
    if (targetedString.includes("Human 1")) return "Human 1";
    if (targetedString.includes("Human 2")) return "Human 2";
    return "Human 1"; 
}

// =========================================================================
// PHASE 5: TALLY CALCULATIONS & RESOLUTION
// =========================================================================
function processBallotCalculations() {
    let tally = { "Human 1": 0, "Human 2": 0, "AI_NODE": 0 };
    
    for (let voter in liveVotes) {
        let target = liveVotes[voter];
        if (tally[target] !== undefined) tally[target]++;
    }

    let maxVotes = -1;
    let expelledNode = null;
    let isTie = false;

    for (let candidate in tally) {
        if (tally[candidate] > maxVotes) {
            maxVotes = tally[candidate];
            expelledNode = candidate;
            isTie = false;
        } else if (tally[candidate] === maxVotes) {
            isTie = true;
        }
    }

    const verdictBanner = document.getElementById('verdict-banner');
    let targetPlayerObject = playerRoles.find(p => p.name === expelledNode);

    if (!verdictBanner) return;

    if (isTie || !expelledNode) {
        verdictBanner.className = "verdict-banner loss";
        verdictBanner.innerHTML = `<strong>POLLING GRID LOCKED.</strong> The system failed to consolidate a absolute majority (>50%). The anomaly hijacked data structures. <strong>IMPOSTER WINS!</strong>`;
    } else if (targetPlayerObject && targetPlayerObject.isImposter) {
        verdictBanner.className = "verdict-banner win";
        verdictBanner.innerHTML = `<strong>ANOMALY PURGED!</strong> You successfully targeted and disconnected ${expelledNode}. The structural integrity is confirmed. <strong>CREWMATES WIN!</strong>`;
    } else {
        verdictBanner.className = "verdict-banner loss";
        verdictBanner.innerHTML = `<strong>CRITICAL ERROR.</strong> You voted to isolate ${expelledNode}, who was entirely Innocent. The paradox corrupted the baseline source code. <strong>IMPOSTER WINS!</strong>`;
    }

    renderFinalReveal();
    switchScreen('results');
}

// =========================================================================
// PHASE 6: FINAL OVERALL NETWORK REVEAL
// =========================================================================
function renderFinalReveal() {
    const container = document.getElementById('final-reveal-list');
    if (!container) return;
    container.innerHTML = '';

    playerRoles.forEach(player => {
        const div = document.createElement('div');
        const isImp = player.isImposter;
        
        div.style.cssText = `
            background: ${isImp ? "rgba(255, 0, 85, 0.08)" : "rgba(0, 242, 254, 0.08)"};
            border: 1px solid ${isImp ? '#ff0055' : '#00f2fe'};
            padding: 1.2rem; margin-bottom: 1rem; border-radius: 6px;
            display: flex; justify-content: space-between; align-items: center;
            font-family: monospace; box-shadow: 0 4px 10px rgba(0,0,0,0.3);
        `;
        
        const castBallotTarget = liveVotes[player.name] || "Abstained";
        
        div.innerHTML = `
            <div style="text-align: left;">
                <strong style="color:#fff; font-size:1.1rem; letter-spacing: 0.5px;">${player.name}</strong> 
                <span style="color:${isImp ? '#ff0055' : '#00f2fe'}; font-weight:bold; margin-left: 5px;">
                    ${isImp ? '⚡ [THE IMPOSTER]' : '[Crewmate]'}
                </span>
                <br><small style="color: #64748b; display: block; margin-top: 0.25rem;">Context File: ${player.hint}</small>
                <br><small style="color: #ffaa00;">Ejected Target Assignment -> ${castBallotTarget.toUpperCase()}</small>
            </div>
            <div style="font-weight: bold; color: #fff; font-size: 1.3rem; letter-spacing: 1px; text-shadow: 0 0 8px rgba(255,255,255,0.15);">
                "${player.word}"
            </div>
        `;
        container.appendChild(div);
    });

    const restartBtn = document.getElementById('play-again-btn');
    if (restartBtn) {
        const cleanRestart = restartBtn.cloneNode(true);
        restartBtn.parentNode.replaceChild(cleanRestart, restartBtn);
        cleanRestart.onclick = () => initSetupScreen();
    }
}

window.addEventListener('DOMContentLoaded', () => {
    initSetupScreen();
});
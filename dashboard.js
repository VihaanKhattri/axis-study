import { auth, ai, db, checkConfig } from './app.js';

// Global state variables
let currentUser = null;
let currentProfile = null;
let currentNotes = [];
let currentFlashcardSets = [];
let currentMindmaps = [];
let activeView = 'timetable';

// Active Player State
let activeDeck = null;
let activeDeckIndex = 0;
let isCardFlipped = false;

// Active Mindmap State
let activeMindmap = null;

// ==========================================
// ON PAGE LOAD
// ==========================================
document.addEventListener("DOMContentLoaded", async () => {
  // Check Supabase configurations for status label
  updateConnBanner();

  // Load auth state
  try {
    currentUser = await auth.getCurrentUser();
    if (!currentUser) {
      console.warn("No active session found. Redirecting to login...");
      window.location.href = './auth.html';
      return;
    }

    // Load profile
    currentProfile = await auth.getProfile(currentUser.id);
    
    // Check if onboarding was completed. If not, fallback or redirect
    if (!currentProfile || !currentProfile.subjects || currentProfile.subjects.length === 0) {
      console.warn("Incomplete onboarding. Redirecting to syllabus setup...");
      switchView('profile');
    }

    // Render profile details
    renderProfileInfo();

    // Load other user data from database
    await loadDashboardData();

    // Render active view
    switchView('timetable');

  } catch (err) {
    console.error("Dashboard initialization error:", err);
    window.location.href = './auth.html';
  }
});

// Update banner status
function updateConnBanner() {
  const config = checkConfig();
  const banner = document.getElementById('config-banner');
  const envBadge = document.getElementById('env-badge');
  const settingsStatus = document.getElementById('settings-conn-status');
  const settingsUrl = document.getElementById('settings-conn-url');

  if (config.isConfigured) {
    if (banner) banner.style.display = 'none';
    if (envBadge) {
      envBadge.innerText = 'Cloud Synced';
      envBadge.className = 'badge badge-teal';
    }
    if (settingsStatus) {
      settingsStatus.innerText = 'Connected to Cloud';
      settingsStatus.style.color = 'var(--teal)';
    }
    if (settingsUrl) {
      settingsUrl.innerText = config.url.replace('https://', '');
    }
  } else {
    if (banner) banner.style.display = 'flex';
    if (envBadge) {
      envBadge.innerText = 'Local Sandbox';
      envBadge.className = 'badge badge-amber';
    }
    if (settingsStatus) {
      settingsStatus.innerText = 'Offline Sandbox';
      settingsStatus.style.color = 'var(--amber)';
    }
    if (settingsUrl) {
      settingsUrl.innerText = 'Local storage fallback';
    }
  }
}

// Render profile data
function renderProfileInfo() {
  if (!currentProfile) return;

  // Sidebar display
  document.getElementById('user-display-name').innerText = currentProfile.name || 'Student';
  document.getElementById('user-display-email').innerText = currentUser.email || 'student@axis.com';

  const subList = document.getElementById('user-subjects-list');
  subList.innerHTML = '';
  if (currentProfile.subjects && Array.isArray(currentProfile.subjects)) {
    currentProfile.subjects.forEach(sub => {
      const b = document.createElement('span');
      b.className = 'badge badge-purple';
      b.style.fontSize = '10px';
      b.innerText = sub;
      subList.appendChild(b);
    });
  }

  // Populate settings form fields
  document.getElementById('settings-name').value = currentProfile.name || '';
  
  // Update selection dropdowns in notes and exam forms
  populateSubjectDropdowns();

  // Render settings pills
  renderSettingsSubjectPills();
  renderSettingsExamList();
}

function populateSubjectDropdowns() {
  const noteSelect = document.getElementById('notes-subject-select');
  const examSelect = document.getElementById('settings-exam-subject');

  noteSelect.innerHTML = '<option value="">-- Select Subject --</option>';
  examSelect.innerHTML = '<option value="">-- Select Subject --</option>';

  if (currentProfile && currentProfile.subjects) {
    currentProfile.subjects.forEach(sub => {
      const opt1 = document.createElement('option');
      opt1.value = sub;
      opt1.innerText = sub;
      noteSelect.appendChild(opt1);

      const opt2 = document.createElement('option');
      opt2.value = sub;
      opt2.innerText = sub;
      examSelect.appendChild(opt2);
    });
  }
}

// Load data across views
async function loadDashboardData() {
  if (!currentUser) return;

  try {
    // 1. Timetable
    const ttable = await db.getTimetable(currentUser.id);
    if (ttable) {
      renderTimetable(ttable);
    } else {
      document.getElementById('timetable-empty').style.display = 'flex';
      document.getElementById('timetable-display').style.display = 'none';
    }

    // 2. Study Notes
    currentNotes = await db.getNotes(currentUser.id);
    renderNotesLibrary();

    // 3. Flashcards
    currentFlashcardSets = await db.getFlashcardSets(currentUser.id);
    renderFlashcardDecks();

    // 4. Mindmaps
    currentMindmaps = await db.getMindmaps(currentUser.id);
    renderMindmapsList();

    // 5. Chat History
    await renderChatHistory();

  } catch (err) {
    console.error("Error loading dashboard data:", err);
  }
}

// ==========================================
// VIEW CONTROLLERS & SWITCHER
// ==========================================
window.switchView = function(viewId) {
  activeView = viewId;

  // Update Sidebar Active state
  document.querySelectorAll('.dash-menu-item').forEach(item => {
    item.classList.remove('active');
  });
  const activeMenu = document.getElementById(`menu-${viewId}`);
  if (activeMenu) activeMenu.classList.add('active');

  // Show active view
  document.querySelectorAll('.dash-view').forEach(view => {
    view.classList.remove('active');
  });
  const activePanel = document.getElementById(`view-${viewId}`);
  if (activePanel) activePanel.classList.add('active');
};

// Handle Log out
window.handleLogout = async function() {
  if (confirm("Are you sure you want to log out?")) {
    await auth.logout();
  }
};

// ==========================================
// 1. TIMETABLE LOGIC
// ==========================================
window.triggerTimetableGeneration = async function() {
  if (!currentProfile || !currentProfile.subjects || currentProfile.subjects.length === 0) {
    alert("Please configure subjects in your Settings/Profile first before generating a plan!");
    switchView('profile');
    return;
  }

  // Show Loading
  document.getElementById('timetable-empty').style.display = 'none';
  document.getElementById('timetable-display').style.display = 'none';
  document.getElementById('timetable-loader').style.display = 'block';
  document.getElementById('btn-generate-timetable').disabled = true;

  try {
    const timetableData = await ai.generateTimetable(currentProfile.subjects, currentProfile.exam_dates || {});
    
    // Save to DB
    await db.saveTimetable(currentUser.id, timetableData);

    // Render
    renderTimetable(timetableData);

    const alertBox = document.getElementById('timetable-alert');
    alertBox.innerText = "✦ Gemini successfully completed your weekly study plan and synchronized to your account.";
    alertBox.style.display = 'block';
    setTimeout(() => { alertBox.style.display = 'none'; }, 5000);

  } catch (err) {
    console.error("Timetable generation failure:", err);
    alert("Timetable generation failed: " + err.message + ". Please try again.");
    document.getElementById('timetable-empty').style.display = 'flex';
  } finally {
    document.getElementById('timetable-loader').style.display = 'none';
    document.getElementById('btn-generate-timetable').disabled = false;
  }
};

function renderTimetable(weekData) {
  const container = document.getElementById('calendar-days-container');
  container.innerHTML = '';

  const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  
  days.forEach(day => {
    const dayCol = document.createElement('div');
    dayCol.className = 'calendar-day';

    const header = document.createElement('div');
    header.className = 'day-header';
    header.innerText = day;
    dayCol.appendChild(header);

    const sessionsContainer = document.createElement('div');
    sessionsContainer.className = 'day-sessions';

    const sessions = weekData[day] || [];
    if (sessions.length === 0) {
      sessionsContainer.innerHTML = `
        <div style="text-align: center; color: var(--text-muted); font-size: 11px; margin-top: 2rem;">
          No sessions planned
        </div>
      `;
    } else {
      sessions.forEach(session => {
        const card = document.createElement('div');
        card.className = 'study-session-card';
        card.innerHTML = `
          <span class="session-subject">${session.subject}</span>
          <span class="session-topic">${session.topic}</span>
          <span class="session-time">⏰ ${session.timeSlot} (${session.durationMinutes}m)</span>
        `;
        sessionsContainer.appendChild(card);
      });
    }

    dayCol.appendChild(sessionsContainer);
    container.appendChild(dayCol);
  });

  document.getElementById('timetable-empty').style.display = 'none';
  document.getElementById('timetable-display').style.display = 'block';
}

// ==========================================
// 2. STUDY NOTES LOGIC
// ==========================================
window.handleNotesGeneration = async function(e) {
  e.preventDefault();

  const select = document.getElementById('notes-subject-select');
  const subject = select.value;
  if (!subject) {
    alert("Please select a subject!");
    return;
  }

  const confidence = document.querySelector('input[name="confidence"]:checked').value;
  const btn = document.getElementById('btn-generate-notes');

  // UI States
  document.getElementById('notes-empty').style.display = 'none';
  document.getElementById('notes-loader').style.display = 'flex';
  btn.disabled = true;

  try {
    const result = await ai.generateNotes(subject, confidence);
    
    // Save note to database
    await db.saveNotes(currentUser.id, subject, confidence, result.content);

    // Reload library
    currentNotes = await db.getNotes(currentUser.id);
    renderNotesLibrary();
    select.value = '';

  } catch (err) {
    console.error("Notes generation failed:", err);
    alert("AI Notes generation failed: " + err.message);
  } finally {
    document.getElementById('notes-loader').style.display = 'none';
    btn.disabled = false;
  }
};

function renderNotesLibrary() {
  const container = document.getElementById('notes-library-container');
  container.innerHTML = '';

  if (currentNotes.length === 0) {
    document.getElementById('notes-empty').style.display = 'flex';
    return;
  }

  document.getElementById('notes-empty').style.display = 'none';

  currentNotes.forEach(note => {
    const card = document.createElement('div');
    card.className = 'card card-hover note-item';
    card.innerHTML = `
      <div>
        <div class="note-item-header">
          <span class="note-item-subject">${note.subject}</span>
          <span class="badge badge-purple">Confidence ${note.confidence_level}/5</span>
        </div>
        <div class="note-item-snippet">${cleanMarkdownSnippet(note.content)}</div>
      </div>
      <div class="note-item-footer">
        <button class="btn btn-ghost btn-sm" onclick="viewNotesDetails('${note.id}')">Read Notes</button>
        <button class="btn btn-danger btn-sm" style="padding: 6px; border:none;" onclick="deleteNotesSet('${note.id}')">🗑️</button>
      </div>
    `;
    container.appendChild(card);
  });
}

function cleanMarkdownSnippet(text) {
  // Strip headers and markdown symbols to get a clean textual excerpt
  return text
    .replace(/[#*`_\[\]]/g, '')
    .substring(0, 150) + '...';
}

// Simple Custom Markdown to HTML Renderer
function parseMarkdownToHTML(markdown) {
  let html = markdown;

  // Headings
  html = html.replace(/### (.*?)\n/g, '<h3>$1</h3>');
  html = html.replace(/## (.*?)\n/g, '<h2>$1</h2>');
  html = html.replace(/# (.*?)\n/g, '<h1>$1</h1>');

  // Bold
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  
  // Blockquotes
  html = html.replace(/^> (.*?)$/gm, '<blockquote>$1</blockquote>');

  // Bullets/List
  html = html.replace(/^\- (.*?)$/gm, '<li>$1</li>');
  html = html.replace(/^\* (.*?)$/gm, '<li>$1</li>');

  // Wrap lists in ul
  // (Naive implementation, wraps lines containing <li>)
  html = html.split('\n').map(line => {
    if (line.trim().startsWith('<li>')) {
      return line;
    }
    return line + '<br>';
  }).join('\n');

  return html;
}

window.viewNotesDetails = function(noteId) {
  const note = currentNotes.find(n => n.id === noteId);
  if (!note) return;

  document.getElementById('modal-note-subject').innerText = note.subject;
  document.getElementById('modal-note-confidence').innerText = `Confidence ${note.confidence_level}/5`;
  document.getElementById('modal-note-body').innerHTML = parseMarkdownToHTML(note.content);

  document.getElementById('notes-viewer-modal').classList.add('active');
};

window.closeNotesModal = function() {
  document.getElementById('notes-viewer-modal').classList.remove('active');
};

window.deleteNotesSet = async function(noteId) {
  if (confirm("Are you sure you want to delete these notes?")) {
    try {
      await db.deleteNote(noteId, currentUser.id);
      currentNotes = currentNotes.filter(n => n.id !== noteId);
      renderNotesLibrary();
    } catch (err) {
      console.error(err);
      alert("Failed to delete notes.");
    }
  }
};


// ==========================================
// 3. FLASHCARDS LOGIC
// ==========================================
window.handleFlashcardsGeneration = async function(e) {
  e.preventDefault();

  const input = document.getElementById('flashcard-topic');
  const topic = input.value.trim();
  if (!topic) return;

  const btn = document.getElementById('btn-generate-fc');

  // Update UI States
  document.getElementById('fc-empty').style.display = 'none';
  document.getElementById('fc-player-content').style.display = 'none';
  document.getElementById('fc-loader').style.display = 'flex';
  btn.disabled = true;

  try {
    const result = await ai.generateFlashcards(topic);
    
    // Save set to DB
    await db.saveFlashcardSet(currentUser.id, topic.substring(0, 35), result.cards);

    // Reload sets
    currentFlashcardSets = await db.getFlashcardSets(currentUser.id);
    renderFlashcardDecks();
    input.value = '';

    // Load newly generated set in player
    if (currentFlashcardSets.length > 0) {
      playDeck(currentFlashcardSets[0].id);
    }

  } catch (err) {
    console.error("Flashcards generation failed:", err);
    alert("Flashcards generation failed: " + err.message);
    document.getElementById('fc-empty').style.display = 'flex';
  } finally {
    document.getElementById('fc-loader').style.display = 'none';
    btn.disabled = false;
  }
};

function renderFlashcardDecks() {
  const container = document.getElementById('deck-list-container');
  container.innerHTML = '';

  if (currentFlashcardSets.length === 0) {
    container.innerHTML = `
      <div style="text-align:center; color: var(--text-muted); font-size:12px; padding:1rem 0;">
        No decks saved
      </div>
    `;
    return;
  }

  currentFlashcardSets.forEach(deck => {
    const row = document.createElement('div');
    row.className = `deck-item ${activeDeck && activeDeck.id === deck.id ? 'active' : ''}`;
    row.id = `deck-row-${deck.id}`;
    row.onclick = () => playDeck(deck.id);
    row.innerHTML = `
      <span style="font-weight: 600; font-size: 13px; text-overflow: ellipsis; white-space: nowrap; overflow: hidden; max-width: 200px;">🎴 ${deck.topic}</span>
      <button class="btn btn-danger btn-sm" style="padding: 4px 6px; border:none; margin-left:8px;" onclick="deleteDeck(event, '${deck.id}')">🗑️</button>
    `;
    container.appendChild(row);
  });
}

window.playDeck = function(deckId) {
  activeDeck = currentFlashcardSets.find(d => d.id === deckId);
  if (!activeDeck) return;

  // Highlight deck
  document.querySelectorAll('.deck-item').forEach(el => el.classList.remove('active'));
  const rowEl = document.getElementById(`deck-row-${deckId}`);
  if (rowEl) rowEl.classList.add('active');

  // Load player view
  document.getElementById('fc-empty').style.display = 'none';
  document.getElementById('fc-player-content').style.display = 'block';

  document.getElementById('player-deck-title').innerText = activeDeck.topic;
  
  // Reset card state
  activeDeckIndex = 0;
  isCardFlipped = false;
  document.getElementById('flipper-container').classList.remove('flipped');

  showCard();
};

function showCard() {
  if (!activeDeck || !activeDeck.cards || activeDeck.cards.length === 0) return;

  const card = activeDeck.cards[activeDeckIndex];
  
  // Before updating content, unflipped if needed
  if (isCardFlipped) {
    toggleCardFlip();
    setTimeout(() => {
      document.getElementById('fc-question').innerText = card.question;
      document.getElementById('fc-answer').innerText = card.answer;
    }, 150);
  } else {
    document.getElementById('fc-question').innerText = card.question;
    document.getElementById('fc-answer').innerText = card.answer;
  }

  document.getElementById('fc-counter').innerText = `Card ${activeDeckIndex + 1} of ${activeDeck.cards.length}`;
}

window.toggleCardFlip = function() {
  isCardFlipped = !isCardFlipped;
  const container = document.getElementById('flipper-container');
  if (isCardFlipped) {
    container.classList.add('flipped');
  } else {
    container.classList.remove('flipped');
  }
};

window.nextCard = function() {
  if (!activeDeck) return;
  if (activeDeckIndex < activeDeck.cards.length - 1) {
    activeDeckIndex++;
    showCard();
  } else {
    alert("Nice job! You have reached the end of this deck.");
  }
};

window.prevCard = function() {
  if (!activeDeck) return;
  if (activeDeckIndex > 0) {
    activeDeckIndex--;
    showCard();
  }
};

window.deleteDeck = async function(e, deckId) {
  e.stopPropagation(); // Avoid triggering playDeck on delete

  if (confirm("Are you sure you want to delete this card deck?")) {
    try {
      await db.deleteFlashcardSet(deckId, currentUser.id);
      currentFlashcardSets = currentFlashcardSets.filter(d => d.id !== deckId);
      
      if (activeDeck && activeDeck.id === deckId) {
        activeDeck = null;
        document.getElementById('fc-player-content').style.display = 'none';
        document.getElementById('fc-empty').style.display = 'flex';
      }

      renderFlashcardDecks();
    } catch (err) {
      console.error(err);
      alert("Failed to delete deck.");
    }
  }
};


// ==========================================
// 4. MIND MAPS LOGIC
// ==========================================
window.handleMindmapGeneration = async function(e) {
  e.preventDefault();

  const input = document.getElementById('mindmap-topic');
  const topic = input.value.trim();
  if (!topic) return;

  const btn = document.getElementById('btn-generate-mm');

  // UI States
  document.getElementById('mm-empty').style.display = 'none';
  document.getElementById('mindmap-svg').style.display = 'none';
  document.getElementById('mm-loader').style.display = 'flex';
  btn.disabled = true;

  try {
    const result = await ai.generateMindmap(topic);
    
    // Save to DB
    await db.saveMindmap(currentUser.id, topic, result);

    // Reload mindmaps
    currentMindmaps = await db.getMindmaps(currentUser.id);
    renderMindmapsList();
    input.value = '';

    // Render newly generated map
    if (currentMindmaps.length > 0) {
      loadMindmap(currentMindmaps[0].id);
    }

  } catch (err) {
    console.error("Mindmap generation failed:", err);
    alert("Mindmap generation failed: " + err.message);
    document.getElementById('mm-empty').style.display = 'flex';
  } finally {
    document.getElementById('mm-loader').style.display = 'none';
    btn.disabled = false;
  }
};

function renderMindmapsList() {
  const container = document.getElementById('mindmap-list-container');
  container.innerHTML = '';

  if (currentMindmaps.length === 0) {
    container.innerHTML = `
      <div style="text-align:center; color: var(--text-muted); font-size:12px; padding:1rem 0;">
        No mind maps saved
      </div>
    `;
    return;
  }

  currentMindmaps.forEach(map => {
    const row = document.createElement('div');
    row.className = `deck-item ${activeMindmap && activeMindmap.id === map.id ? 'active' : ''}`;
    row.id = `map-row-${map.id}`;
    row.onclick = () => loadMindmap(map.id);
    row.innerHTML = `
      <span style="font-weight:600; font-size:13px; text-overflow:ellipsis; white-space:nowrap; overflow:hidden; max-width:160px;">🗺 ${map.topic}</span>
      <button class="btn btn-danger btn-sm" style="padding:4px 6px; border:none;" onclick="deleteMindmap(event, '${map.id}')">🗑️</button>
    `;
    container.appendChild(row);
  });
}

window.loadMindmap = function(mapId) {
  activeMindmap = currentMindmaps.find(m => m.id === mapId);
  if (!activeMindmap) return;

  // Highlight active
  document.querySelectorAll('#mindmap-list-container .deck-item').forEach(el => el.classList.remove('active'));
  const rowEl = document.getElementById(`map-row-${mapId}`);
  if (rowEl) rowEl.classList.add('active');

  // Display map
  document.getElementById('mm-empty').style.display = 'none';
  const svg = document.getElementById('mindmap-svg');
  svg.style.display = 'block';

  drawRadialMindmap(activeMindmap.map_data);
};

// Radial Mind Map SVG drawing layout
function drawRadialMindmap(data) {
  const svg = document.getElementById('mindmap-svg');
  svg.innerHTML = ''; // Clear canvas

  const topic = data.topic || 'Concept';
  const branches = data.branches || [];

  // Dimensions of SVG Container
  const cx = 350; // Center X
  const cy = 255; // Center Y

  // Draw Connections (lines) FIRST so they render underneath nodes
  branches.forEach((branch, i) => {
    const angle = (2 * Math.PI * i) / branches.length;
    
    // Radial radius level 1
    const r1 = 150;
    const bx = cx + r1 * Math.cos(angle);
    const by = cy + r1 * Math.sin(angle);

    // Draw Line from Center to Branch
    const centerLine = document.createElementNS("http://www.w3.org/2000/svg", "line");
    centerLine.setAttribute("x1", cx);
    centerLine.setAttribute("y1", cy);
    centerLine.setAttribute("x2", bx);
    centerLine.setAttribute("y2", by);
    centerLine.setAttribute("stroke", "var(--primary)");
    centerLine.setAttribute("stroke-width", "2");
    centerLine.setAttribute("class", "mindmap-line");
    svg.appendChild(centerLine);

    // Draw connections from Branch to Subtopics
    const subtopics = branch.subtopics || [];
    subtopics.forEach((sub, j) => {
      // Offset angle for subtopics
      const spreadAngle = 0.25; // spread offset
      const subAngle = angle + (j - (subtopics.length - 1) / 2) * spreadAngle;
      
      const r2 = 235;
      const sx = cx + r2 * Math.cos(subAngle);
      const sy = cy + r2 * Math.sin(subAngle);

      const branchLine = document.createElementNS("http://www.w3.org/2000/svg", "line");
      branchLine.setAttribute("x1", bx);
      branchLine.setAttribute("y1", by);
      branchLine.setAttribute("x2", sx);
      branchLine.setAttribute("y2", sy);
      branchLine.setAttribute("stroke", "var(--text-muted)");
      branchLine.setAttribute("stroke-width", "1");
      branchLine.setAttribute("class", "mindmap-line");
      svg.appendChild(branchLine);
    });
  });

  // Draw Center Topic Node
  const centerGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
  
  const centerCircle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  centerCircle.setAttribute("cx", cx);
  centerCircle.setAttribute("cy", cy);
  centerCircle.setAttribute("r", "52");
  centerCircle.setAttribute("fill", "var(--primary)");
  centerCircle.setAttribute("stroke", "var(--border-strong)");
  centerCircle.setAttribute("stroke-width", "2");
  centerCircle.setAttribute("class", "node-circle");
  centerGroup.appendChild(centerCircle);

  const centerText = document.createElementNS("http://www.w3.org/2000/svg", "text");
  centerText.setAttribute("x", cx);
  centerText.setAttribute("y", cy + 5);
  centerText.setAttribute("text-anchor", "middle");
  centerText.setAttribute("fill", "#ffffff");
  centerText.setAttribute("class", "node-text");
  centerText.setAttribute("style", "font-weight: 700; font-size: 11px;");
  centerText.textContent = truncateString(topic, 14);
  centerGroup.appendChild(centerText);
  svg.appendChild(centerGroup);

  // Draw Branch & Subtopic Nodes
  branches.forEach((branch, i) => {
    const angle = (2 * Math.PI * i) / branches.length;
    const r1 = 150;
    const bx = cx + r1 * Math.cos(angle);
    const by = cy + r1 * Math.sin(angle);

    // Color coordination based on branch
    const accentColors = ["var(--teal)", "var(--amber)", "var(--coral)", "var(--primary)", "#4A5568"];
    const accentColor = accentColors[i % accentColors.length];

    // Branch group
    const branchGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
    
    const branchRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    branchRect.setAttribute("x", bx - 60);
    branchRect.setAttribute("y", by - 18);
    branchRect.setAttribute("width", "120");
    branchRect.setAttribute("height", "36");
    branchRect.setAttribute("rx", "6");
    branchRect.setAttribute("fill", accentColor);
    branchRect.setAttribute("stroke", "var(--border-strong)");
    branchRect.setAttribute("stroke-width", "1.5");
    branchRect.setAttribute("class", "node-circle");
    branchGroup.appendChild(branchRect);

    const branchText = document.createElementNS("http://www.w3.org/2000/svg", "text");
    branchText.setAttribute("x", bx);
    branchText.setAttribute("y", by + 4);
    branchText.setAttribute("text-anchor", "middle");
    branchText.setAttribute("fill", "#ffffff");
    branchText.setAttribute("class", "node-text");
    branchText.setAttribute("style", "font-weight: 600; font-size: 11px;");
    branchText.textContent = truncateString(branch.title, 16);
    branchGroup.appendChild(branchText);
    svg.appendChild(branchGroup);

    // Subtopic nodes
    const subtopics = branch.subtopics || [];
    subtopics.forEach((sub, j) => {
      const spreadAngle = 0.25;
      const subAngle = angle + (j - (subtopics.length - 1) / 2) * spreadAngle;
      const r2 = 235;
      const sx = cx + r2 * Math.cos(subAngle);
      const sy = cy + r2 * Math.sin(subAngle);

      const subGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");

      const subRect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      subRect.setAttribute("x", sx - 50);
      subRect.setAttribute("y", sy - 14);
      subRect.setAttribute("width", "100");
      subRect.setAttribute("height", "28");
      subRect.setAttribute("rx", "4");
      subRect.setAttribute("fill", "#ffffff");
      subRect.setAttribute("stroke", "var(--border-light)");
      subRect.setAttribute("stroke-width", "1");
      subRect.setAttribute("class", "node-circle");
      subGroup.appendChild(subRect);

      const subText = document.createElementNS("http://www.w3.org/2000/svg", "text");
      subText.setAttribute("x", sx);
      subText.setAttribute("y", by + 4);
      subText.setAttribute("y", sy + 4);
      subText.setAttribute("text-anchor", "middle");
      subText.setAttribute("fill", "var(--text-primary)");
      subText.setAttribute("class", "node-text");
      subText.setAttribute("style", "font-size: 10px; font-weight: 500;");
      subText.textContent = truncateString(sub, 14);
      subGroup.appendChild(subText);
      svg.appendChild(subGroup);
    });
  });
}

function truncateString(str, len) {
  if (str.length > len) {
    return str.substring(0, len - 2) + '..';
  }
  return str;
}

window.deleteMindmap = async function(e, mapId) {
  e.stopPropagation();

  if (confirm("Are you sure you want to delete this mind map?")) {
    try {
      await db.deleteMindmap(mapId, currentUser.id);
      currentMindmaps = currentMindmaps.filter(m => m.id !== mapId);
      
      if (activeMindmap && activeMindmap.id === mapId) {
        activeMindmap = null;
        document.getElementById('mindmap-svg').style.display = 'none';
        document.getElementById('mm-empty').style.display = 'flex';
      }

      renderMindmapsList();
    } catch (err) {
      console.error(err);
      alert("Failed to delete mind map.");
    }
  }
};


// ==========================================
// 5. AI CHAT BOT LOGIC
// ==========================================
window.renderChatHistory = async function() {
  const container = document.getElementById('chat-history-container');
  container.innerHTML = '';

  const messages = await db.getMessages(currentUser.id);
  
  if (messages.length === 0) {
    // Initial Syllabus Welcome Greeting
    const welcomeText = `Hello ${currentProfile?.name || 'Student'}! 👋 I am **Axis**, your intelligent study assistant.
I notice you are preparing for **${currentProfile?.subjects?.join(', ') || 'your subjects'}**. 

How can I support your study sessions today? I can:
- Explain difficult concepts in clear language
- Break down complex topics step-by-step
- Quiz you on key definitions or equations
`;
    // Render Welcome
    appendChatMessage('assistant', welcomeText);
  } else {
    messages.forEach(msg => {
      appendChatMessage(msg.role, msg.content);
    });
  }
  scrollToChatBottom();
};

function appendChatMessage(role, text) {
  const container = document.getElementById('chat-history-container');
  
  const msgDiv = document.createElement('div');
  msgDiv.className = `chat-message ${role}`;

  const avatar = document.createElement('div');
  avatar.className = 'chat-avatar';
  avatar.innerText = role === 'assistant' ? '🤖' : '👤';
  msgDiv.appendChild(avatar);

  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble markdown-content';
  bubble.innerHTML = parseMarkdownToHTML(text);
  msgDiv.appendChild(bubble);

  container.appendChild(msgDiv);
}

function scrollToChatBottom() {
  const container = document.getElementById('chat-history-container');
  container.scrollTop = container.scrollHeight;
}

window.handleSendMessage = async function(e) {
  e.preventDefault();

  const input = document.getElementById('chat-user-input');
  const text = input.value.trim();
  if (!text) return;

  const btn = document.getElementById('btn-send-message');

  // 1. Show user message instantly
  appendChatMessage('user', text);
  input.value = '';
  scrollToChatBottom();

  // Save to DB
  await db.saveMessage(currentUser.id, 'user', text);

  // 2. Add loading bubble
  const container = document.getElementById('chat-history-container');
  const loadingBubble = document.createElement('div');
  loadingBubble.className = 'chat-message assistant';
  loadingBubble.id = 'chat-temp-loading';
  loadingBubble.innerHTML = `
    <div class="chat-avatar">🤖</div>
    <div class="chat-bubble" style="color: var(--text-muted);">
      <div class="spinner" style="width:14px; height:14px; border-width:2px; vertical-align:middle; margin-right:6px;"></div> Thinking...
    </div>
  `;
  container.appendChild(loadingBubble);
  scrollToChatBottom();
  btn.disabled = true;

  try {
    // Collect all history
    const allMsgs = await db.getMessages(currentUser.id);
    const apiMessages = allMsgs.map(m => ({ role: m.role, content: m.content }));

    // Send to proxy API
    const response = await ai.chat(apiMessages);

    // Delete loading bubble
    const temp = document.getElementById('chat-temp-loading');
    if (temp) temp.remove();

    // 3. Append response
    appendChatMessage('assistant', response.content);
    scrollToChatBottom();

    // Save to DB
    await db.saveMessage(currentUser.id, 'assistant', response.content);

  } catch (err) {
    console.error("Chatbot response failed:", err);
    const temp = document.getElementById('chat-temp-loading');
    if (temp) temp.remove();
    appendChatMessage('assistant', "⚠️ My connection got lost. Please check your internet connection or try again in a moment.");
  } finally {
    btn.disabled = false;
  }
};

window.handleClearChat = async function() {
  if (confirm("Are you sure you want to clear your chat history?")) {
    try {
      await db.clearMessages(currentUser.id);
      await renderChatHistory();
    } catch (err) {
      console.error(err);
      alert("Failed to clear chat history.");
    }
  }
};


// ==========================================
// 6. SETTINGS & PROFILE LOGIC
// ==========================================
function renderSettingsSubjectPills() {
  const container = document.getElementById('settings-subjects-container');
  container.innerHTML = '';

  if (!currentProfile || !currentProfile.subjects) return;

  currentProfile.subjects.forEach(sub => {
    const pill = document.createElement('div');
    pill.className = 'subject-pill';
    pill.innerHTML = `
      <span>${sub}</span>
      <button type="button" onclick="removeSettingsSubject('${sub}')">×</button>
    `;
    container.appendChild(pill);
  });
}

window.addSettingsSubject = function() {
  const input = document.getElementById('settings-subject-input');
  const subject = input.value.trim();
  if (!subject) return;

  if (!currentProfile.subjects) currentProfile.subjects = [];

  if (currentProfile.subjects.includes(subject)) {
    input.value = '';
    return;
  }

  currentProfile.subjects.push(subject);
  input.value = '';

  renderSettingsSubjectPills();
  populateSubjectDropdowns();
};

window.removeSettingsSubject = function(subject) {
  if (!currentProfile.subjects) return;
  currentProfile.subjects = currentProfile.subjects.filter(s => s !== subject);
  
  // Clean related exam date
  if (currentProfile.exam_dates) {
    delete currentProfile.exam_dates[subject];
  }

  renderSettingsSubjectPills();
  renderSettingsExamList();
  populateSubjectDropdowns();
};

function renderSettingsExamList() {
  const container = document.getElementById('settings-exam-list');
  container.innerHTML = '';

  if (!currentProfile || !currentProfile.exam_dates) return;

  Object.entries(currentProfile.exam_dates).forEach(([sub, date]) => {
    const item = document.createElement('div');
    item.style.cssText = 'display: flex; justify-content: space-between; align-items: center; background-color: var(--bg-gray); padding: 6px 12px; border-radius: var(--radius-sm); font-size: 13px; border: 1px solid var(--border-light);';
    item.innerHTML = `
      <span><strong>${sub}:</strong> ${date}</span>
      <button type="button" onclick="removeSettingsExam('${sub}')" style="background: none; border: none; color: var(--coral); cursor: pointer; font-size: 14px; font-weight: bold;">×</button>
    `;
    container.appendChild(item);
  });
}

window.addSettingsExam = function() {
  const select = document.getElementById('settings-exam-subject');
  const dateInput = document.getElementById('settings-exam-date');

  const sub = select.value;
  const date = dateInput.value;

  if (!sub || !date) return;

  if (!currentProfile.exam_dates) currentProfile.exam_dates = {};
  currentProfile.exam_dates[sub] = date;

  select.value = '';
  dateInput.value = '';

  renderSettingsExamList();
};

window.removeSettingsExam = function(sub) {
  if (!currentProfile.exam_dates) return;
  delete currentProfile.exam_dates[sub];
  renderSettingsExamList();
};

window.handleProfileUpdate = async function(e) {
  e.preventDefault();

  const name = document.getElementById('settings-name').value.trim();
  const btn = document.getElementById('btn-save-profile');

  if (!name) {
    alert("Name is required!");
    return;
  }

  if (!currentProfile.subjects || currentProfile.subjects.length === 0) {
    alert("Please add at least one subject to study!");
    return;
  }

  btn.disabled = true;
  btn.querySelector('span').innerText = 'Saving profile...';

  try {
    const updates = {
      name: name,
      subjects: currentProfile.subjects,
      exam_dates: currentProfile.exam_dates || {}
    };

    await auth.updateProfile(currentUser.id, updates);

    // Refresh profile state
    currentProfile = await auth.getProfile(currentUser.id);
    renderProfileInfo();

    alert("Profile and syllabus targets updated successfully!");
  } catch (err) {
    console.error(err);
    alert("Failed to save profile modifications.");
  } finally {
    btn.disabled = false;
    btn.querySelector('span').innerText = 'Save Profile Changes';
  }
};

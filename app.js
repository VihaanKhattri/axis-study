import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

// ==========================================
// CONFIGURATION KEYS (FALLBACK TO CONSTANTS)
// ==========================================
const SUPABASE_URL = 'https://xdjmxkavckejvcolrbxa.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_67PVmVwq_nztt4N9RfwmSw_DsGqFdKM';
const GEMINI_API_KEY = 'AIzaSyDBHkZhl3bmmtLeYKESHIFPcUsqQej3HyY';
const GEMINI_MODEL = 'gemini-1.5-flash';

let supabase = null;
let isSupabaseConfigured = false;

// Check if Supabase keys have been substituted
if (SUPABASE_URL && SUPABASE_URL !== 'YOUR_SUPABASE_URL' && SUPABASE_ANON_KEY && SUPABASE_ANON_KEY !== 'YOUR_SUPABASE_ANON_KEY') {
  try {
    supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    isSupabaseConfigured = true;
    console.log("Supabase successfully initialized.");
  } catch (err) {
    console.error("Failed to initialize Supabase:", err);
  }
} else {
  console.warn("Supabase keys are not set. Axis will automatically fall back to local mock storage so you can preview everything seamlessly!");
}

// Check configuration status helper
export function checkConfig() {
  return {
    isConfigured: isSupabaseConfigured,
    url: SUPABASE_URL,
    key: SUPABASE_ANON_KEY
  };
}

// ==========================================
// LOCAL STORAGE AUTO-FALLBACK REPO (MOCK ENGINE)
// ==========================================
const mockRepo = {
  getCurrentUser() {
    const userStr = localStorage.getItem('axis_mock_user');
    return userStr ? JSON.parse(userStr) : null;
  },
  signUp(email, password, name) {
    const mockUser = {
      id: 'mock-user-123',
      email,
      user_metadata: { name },
      created_at: new Date().toISOString()
    };
    localStorage.setItem('axis_mock_user', JSON.stringify(mockUser));
    
    // Create initial user profile
    const profile = {
      id: mockUser.id,
      name,
      subjects: [],
      exam_dates: {},
      created_at: mockUser.created_at
    };
    localStorage.setItem(`axis_mock_profile_${mockUser.id}`, JSON.stringify(profile));
    return { user: mockUser };
  },
  login(email, password) {
    const mockUser = {
      id: 'mock-user-123',
      email,
      user_metadata: { name: 'Demo Student' },
      created_at: new Date().toISOString()
    };
    localStorage.setItem('axis_mock_user', JSON.stringify(mockUser));
    
    // If profile doesn't exist, create one
    let profile = localStorage.getItem(`axis_mock_profile_${mockUser.id}`);
    if (!profile) {
      profile = {
        id: mockUser.id,
        name: 'Demo Student',
        subjects: ['Maths', 'Physics', 'Chemistry'],
        exam_dates: { 'Maths': '2026-07-15', 'Physics': '2026-07-19' },
        created_at: mockUser.created_at
      };
      localStorage.setItem(`axis_mock_profile_${mockUser.id}`, JSON.stringify(profile));
    }
    return { user: mockUser };
  },
  logout() {
    localStorage.removeItem('axis_mock_user');
  },
  getProfile(userId) {
    const profileStr = localStorage.getItem(`axis_mock_profile_${userId}`);
    if (profileStr) return JSON.parse(profileStr);
    return {
      id: userId,
      name: 'Demo Student',
      subjects: [],
      exam_dates: {},
      created_at: new Date().toISOString()
    };
  },
  updateProfile(userId, updates) {
    const current = this.getProfile(userId);
    const updated = { ...current, ...updates };
    localStorage.setItem(`axis_mock_profile_${userId}`, JSON.stringify(updated));
    return updated;
  },
  
  // Timetables
  saveTimetable(userId, weekData) {
    localStorage.setItem(`axis_mock_timetable_${userId}`, JSON.stringify(weekData));
    return weekData;
  },
  getTimetable(userId) {
    const data = localStorage.getItem(`axis_mock_timetable_${userId}`);
    return data ? JSON.parse(data) : null;
  },

  // Notes
  saveNote(userId, subject, confidenceLevel, content) {
    const notes = this.getNotes(userId);
    const newNote = {
      id: 'note_' + Date.now(),
      user_id: userId,
      subject,
      confidence_level: confidenceLevel,
      content,
      created_at: new Date().toISOString()
    };
    notes.unshift(newNote);
    localStorage.setItem(`axis_mock_notes_${userId}`, JSON.stringify(notes));
    return newNote;
  },
  getNotes(userId) {
    const notes = localStorage.getItem(`axis_mock_notes_${userId}`);
    return notes ? JSON.parse(notes) : [];
  },
  deleteNote(noteId, userId) {
    const notes = this.getNotes(userId);
    const filtered = notes.filter(n => n.id !== noteId);
    localStorage.setItem(`axis_mock_notes_${userId}`, JSON.stringify(filtered));
  },

  // Flashcards
  saveFlashcardSet(userId, topic, cards) {
    const list = this.getFlashcardSets(userId);
    const newSet = {
      id: 'fc_' + Date.now(),
      user_id: userId,
      topic,
      cards,
      created_at: new Date().toISOString()
    };
    list.unshift(newSet);
    localStorage.setItem(`axis_mock_fc_${userId}`, JSON.stringify(list));
    return newSet;
  },
  getFlashcardSets(userId) {
    const list = localStorage.getItem(`axis_mock_fc_${userId}`);
    return list ? JSON.parse(list) : [];
  },
  deleteFlashcardSet(setId, userId) {
    const list = this.getFlashcardSets(userId);
    const filtered = list.filter(s => s.id !== setId);
    localStorage.setItem(`axis_mock_fc_${userId}`, JSON.stringify(filtered));
  },

  // Mindmaps
  saveMindmap(userId, topic, mapData) {
    const list = this.getMindmaps(userId);
    const newMap = {
      id: 'mm_' + Date.now(),
      user_id: userId,
      topic,
      map_data: mapData,
      created_at: new Date().toISOString()
    };
    list.unshift(newMap);
    localStorage.setItem(`axis_mock_mm_${userId}`, JSON.stringify(list));
    return newMap;
  },
  getMindmaps(userId) {
    const list = localStorage.getItem(`axis_mock_mm_${userId}`);
    return list ? JSON.parse(list) : [];
  },
  deleteMindmap(mapId, userId) {
    const list = this.getMindmaps(userId);
    const filtered = list.filter(m => m.id !== mapId);
    localStorage.setItem(`axis_mock_mm_${userId}`, JSON.stringify(filtered));
  },

  // Messages (Chat history)
  saveMessage(userId, role, content) {
    const list = this.getMessages(userId);
    const newMsg = {
      id: 'msg_' + Date.now(),
      user_id: userId,
      role,
      content,
      created_at: new Date().toISOString()
    };
    list.push(newMsg);
    localStorage.setItem(`axis_mock_msg_${userId}`, JSON.stringify(list));
    return newMsg;
  },
  getMessages(userId) {
    const list = localStorage.getItem(`axis_mock_msg_${userId}`);
    return list ? JSON.parse(list) : [];
  },
  clearMessages(userId) {
    localStorage.removeItem(`axis_mock_msg_${userId}`);
  }
};


// ==========================================
// COMBINED CLIENT AUTH API
// ==========================================
export const auth = {
  async signUp(email, password, name) {
    if (!isSupabaseConfigured) {
      return mockRepo.signUp(email, password, name);
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { name }
      }
    });
    if (error) throw error;
    return data;
  },

  async login(email, password) {
    if (!isSupabaseConfigured) {
      return mockRepo.login(email, password);
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  },

  async logout() {
    if (!isSupabaseConfigured) {
      mockRepo.logout();
    } else {
      await supabase.auth.signOut();
    }
    window.location.href = './index.html';
  },

  async getCurrentUser() {
    if (!isSupabaseConfigured) {
      return mockRepo.getCurrentUser();
    }
    const { data: { user } } = await supabase.auth.getUser();
    return user;
  },

  async getProfile(userId) {
    if (!isSupabaseConfigured) {
      return mockRepo.getProfile(userId);
    }
    const { data, error } = await supabase.from('users').select('*').eq('id', userId).single();
    if (error) {
      console.error("Error fetching profile:", error);
      // Fallback profile
      return { id: userId, name: "Student", subjects: [], exam_dates: {} };
    }
    return data;
  },

  async updateProfile(userId, updates) {
    if (!isSupabaseConfigured) {
      return mockRepo.updateProfile(userId, updates);
    }
    const { data, error } = await supabase.from('users').update(updates).eq('id', userId);
    if (error) throw error;
    return data;
  }
};


// ==========================================
// GEMINI API CALLS
// ==========================================
export const ai = {
  async generateTimetable(subjects, examDates) {
    const res = await fetch("/api/gemini/timetable", {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "X-Gemini-API-Key": GEMINI_API_KEY,
        "X-Gemini-Model": GEMINI_MODEL
      },
      body: JSON.stringify({ subjects, examDates, apiKey: GEMINI_API_KEY, model: GEMINI_MODEL }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Failed to generate timetable");
    }
    return await res.json();
  },

  async generateNotes(subject, confidenceLevel) {
    const res = await fetch("/api/gemini/notes", {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "X-Gemini-API-Key": GEMINI_API_KEY,
        "X-Gemini-Model": GEMINI_MODEL
      },
      body: JSON.stringify({ subject, confidenceLevel, apiKey: GEMINI_API_KEY, model: GEMINI_MODEL }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Failed to generate notes");
    }
    return await res.json();
  },

  async generateFlashcards(topic) {
    const res = await fetch("/api/gemini/flashcards", {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "X-Gemini-API-Key": GEMINI_API_KEY,
        "X-Gemini-Model": GEMINI_MODEL
      },
      body: JSON.stringify({ topic, apiKey: GEMINI_API_KEY, model: GEMINI_MODEL }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Failed to generate flashcards");
    }
    return await res.json();
  },

  async generateMindmap(topic) {
    const res = await fetch("/api/gemini/mindmap", {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "X-Gemini-API-Key": GEMINI_API_KEY,
        "X-Gemini-Model": GEMINI_MODEL
      },
      body: JSON.stringify({ topic, apiKey: GEMINI_API_KEY, model: GEMINI_MODEL }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Failed to generate mindmap");
    }
    return await res.json();
  },

  async chat(messages) {
    const res = await fetch("/api/gemini/chat", {
      method: "POST",
      headers: { 
        "Content-Type": "application/json",
        "X-Gemini-API-Key": GEMINI_API_KEY,
        "X-Gemini-Model": GEMINI_MODEL
      },
      body: JSON.stringify({ messages, apiKey: GEMINI_API_KEY, model: GEMINI_MODEL }),
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || "Failed to chat");
    }
    return await res.json();
  }
};


// ==========================================
// DATABASE PERSISTENCE
// ==========================================
export const db = {
  async saveTimetable(userId, weekData) {
    if (!isSupabaseConfigured) {
      return mockRepo.saveTimetable(userId, weekData);
    }
    // Delete older timetables to prevent bloat
    const { error: delError } = await supabase.from('timetables').delete().eq('user_id', userId);
    if (delError) console.error("Error clearing old timetables:", delError);

    const { data, error } = await supabase.from('timetables').insert({ user_id: userId, week_data: weekData }).select();
    if (error) throw error;
    return data;
  },

  async getTimetable(userId) {
    if (!isSupabaseConfigured) {
      return mockRepo.getTimetable(userId);
    }
    const { data, error } = await supabase.from('timetables').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(1);
    if (error) console.error("Error fetching timetable:", error);
    return data && data.length > 0 ? data[0].week_data : null;
  },

  async saveNotes(userId, subject, confidenceLevel, content) {
    if (!isSupabaseConfigured) {
      return mockRepo.saveNote(userId, subject, confidenceLevel, content);
    }
    const { data, error } = await supabase.from('notes').insert({
      user_id: userId,
      subject,
      confidence_level: confidenceLevel,
      content
    }).select();
    if (error) throw error;
    return data;
  },

  async getNotes(userId) {
    if (!isSupabaseConfigured) {
      return mockRepo.getNotes(userId);
    }
    const { data, error } = await supabase.from('notes').select('*').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) {
      console.error("Error fetching notes:", error);
      return [];
    }
    return data || [];
  },

  async deleteNote(noteId, userId) {
    if (!isSupabaseConfigured) {
      return mockRepo.deleteNote(noteId, userId);
    }
    const { error } = await supabase.from('notes').delete().eq('id', noteId).eq('user_id', userId);
    if (error) throw error;
  },

  async saveFlashcardSet(userId, topic, cards) {
    if (!isSupabaseConfigured) {
      return mockRepo.saveFlashcardSet(userId, topic, cards);
    }
    const { data, error } = await supabase.from('flashcards').insert({
      user_id: userId,
      topic,
      cards
    }).select();
    if (error) throw error;
    return data;
  },

  async getFlashcardSets(userId) {
    if (!isSupabaseConfigured) {
      return mockRepo.getFlashcardSets(userId);
    }
    const { data, error } = await supabase.from('flashcards').select('*').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) {
      console.error("Error fetching flashcards:", error);
      return [];
    }
    return data || [];
  },

  async deleteFlashcardSet(setId, userId) {
    if (!isSupabaseConfigured) {
      return mockRepo.deleteFlashcardSet(setId, userId);
    }
    const { error } = await supabase.from('flashcards').delete().eq('id', setId).eq('user_id', userId);
    if (error) throw error;
  },

  async saveMindmap(userId, topic, mapData) {
    if (!isSupabaseConfigured) {
      return mockRepo.saveMindmap(userId, topic, mapData);
    }
    const { data, error } = await supabase.from('mindmaps').insert({
      user_id: userId,
      topic,
      map_data: mapData
    }).select();
    if (error) throw error;
    return data;
  },

  async getMindmaps(userId) {
    if (!isSupabaseConfigured) {
      return mockRepo.getMindmaps(userId);
    }
    const { data, error } = await supabase.from('mindmaps').select('*').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) {
      console.error("Error fetching mindmaps:", error);
      return [];
    }
    return data || [];
  },

  async deleteMindmap(mapId, userId) {
    if (!isSupabaseConfigured) {
      return mockRepo.deleteMindmap(mapId, userId);
    }
    const { error } = await supabase.from('mindmaps').delete().eq('id', mapId).eq('user_id', userId);
    if (error) throw error;
  },

  async saveMessage(userId, role, content) {
    if (!isSupabaseConfigured) {
      return mockRepo.saveMessage(userId, role, content);
    }
    const { data, error } = await supabase.from('messages').insert({
      user_id: userId,
      role,
      content
    }).select();
    if (error) throw error;
    return data;
  },

  async getMessages(userId) {
    if (!isSupabaseConfigured) {
      return mockRepo.getMessages(userId);
    }
    const { data, error } = await supabase.from('messages').select('*').eq('user_id', userId).order('created_at', { ascending: true });
    if (error) {
      console.error("Error fetching messages:", error);
      return [];
    }
    return data || [];
  },

  async clearMessages(userId) {
    if (!isSupabaseConfigured) {
      return mockRepo.clearMessages(userId);
    }
    const { error } = await supabase.from('messages').delete().eq('user_id', userId);
    if (error) throw error;
  }
};

export { supabase, isSupabaseConfigured };

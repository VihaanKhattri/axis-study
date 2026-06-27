-- ==========================================
-- SUPABASE SCHEMA FOR AXIS STUDY COMPANION
-- Copy and paste this directly into the Supabase SQL Editor
-- ==========================================

-- 1. Create public.users table (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.users (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    subjects TEXT[] DEFAULT ARRAY[]::TEXT[],
    exam_dates JSONB DEFAULT '{}'::JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS on users
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow read access to anyone" ON public.users 
    FOR SELECT USING (true);

CREATE POLICY "Allow user to update own profile" ON public.users 
    FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Allow user to insert own profile" ON public.users 
    FOR INSERT WITH CHECK (auth.uid() = id);


-- 2. Create timetables table
CREATE TABLE IF NOT EXISTS public.timetables (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    week_data JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS on timetables
ALTER TABLE public.timetables ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow user to read own timetable" ON public.timetables 
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Allow user to insert own timetable" ON public.timetables 
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Allow user to update own timetable" ON public.timetables 
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Allow user to delete own timetable" ON public.timetables 
    FOR DELETE USING (auth.uid() = user_id);


-- 3. Create notes table
CREATE TABLE IF NOT EXISTS public.notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    confidence_level INTEGER NOT NULL,
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS on notes
ALTER TABLE public.notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow user to read own notes" ON public.notes 
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Allow user to insert own notes" ON public.notes 
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Allow user to update own notes" ON public.notes 
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Allow user to delete own notes" ON public.notes 
    FOR DELETE USING (auth.uid() = user_id);


-- 4. Create flashcards table
CREATE TABLE IF NOT EXISTS public.flashcards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    topic TEXT NOT NULL,
    cards JSONB NOT NULL DEFAULT '[]'::JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS on flashcards
ALTER TABLE public.flashcards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow user to read own flashcards" ON public.flashcards 
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Allow user to insert own flashcards" ON public.flashcards 
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Allow user to update own flashcards" ON public.flashcards 
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Allow user to delete own flashcards" ON public.flashcards 
    FOR DELETE USING (auth.uid() = user_id);


-- 5. Create mindmaps table
CREATE TABLE IF NOT EXISTS public.mindmaps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    topic TEXT NOT NULL,
    map_data JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS on mindmaps
ALTER TABLE public.mindmaps ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow user to read own mindmaps" ON public.mindmaps 
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Allow user to insert own mindmaps" ON public.mindmaps 
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Allow user to update own mindmaps" ON public.mindmaps 
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Allow user to delete own mindmaps" ON public.mindmaps 
    FOR DELETE USING (auth.uid() = user_id);


-- 6. Create messages table
CREATE TABLE IF NOT EXISTS public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- Enable RLS on messages
ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow user to read own messages" ON public.messages 
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Allow user to insert own messages" ON public.messages 
    FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Allow user to delete own messages" ON public.messages 
    FOR DELETE USING (auth.uid() = user_id);


-- ==========================================
-- AUTOMATIC PROFILE TRIGGER ON SIGN-UP
-- ==========================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger AS $$
BEGIN
  INSERT INTO public.users (id, name, subjects, exam_dates)
  VALUES (
    new.id,
    COALESCE(new.raw_user_meta_data->>'name', 'Student'),
    ARRAY[]::TEXT[],
    '{}'::JSONB
  );
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create the trigger if it doesn't already exist
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

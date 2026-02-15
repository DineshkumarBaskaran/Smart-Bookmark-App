"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import AuthButton from "@/components/AuthButton";

export default function Home() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [bookmarks, setBookmarks] = useState<any[]>([]);

  // 1️⃣ Get logged-in user
  useEffect(() => {
    const fetchUser = async () => {
      const { data } = await supabase.auth.getUser();
      setUser(data.user);
      setLoading(false);
    };
    fetchUser();

    // Listen for auth changes
    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setUser(session?.user || null);
        setLoading(false);
      }
    );

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  // 2️⃣ Fetch bookmarks & setup real-time updates
  useEffect(() => {
    if (!user) return;

    const fetchBookmarks = async () => {
      const { data, error } = await supabase
        .from("bookmarks")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error) console.error("Error fetching bookmarks:", error);
      else setBookmarks(data || []);
    };

    fetchBookmarks();

    // Real-time subscription using Supabase v2
    const bookmarkChannel = supabase
      .channel('public:bookmarks')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'bookmarks', filter: `user_id=eq.${user.id}` },
        (payload) => {
          setBookmarks((prev) => [payload.new, ...prev]);
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'bookmarks', filter: `user_id=eq.${user.id}` },
        (payload) => {
          setBookmarks((prev) => prev.filter((b) => b.id !== payload.old.id));
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(bookmarkChannel);
    };
  }, [user]);

  // 3️⃣ Add a bookmark
  const handleAdd = async () => {
    if (!title || !url) return alert("Fill both Title and URL");

    const { data : { user } } = await supabase.auth.getUser();
    console.log("User:", user);
    console.log("Adding bookmark:", { title, url, user_id: user?.id });
    const { error, data } = await supabase.from("bookmarks").insert([
      { title, url, user_id: user?.id }
    ]).select();

    if (error) {
      console.error("Failed to add bookmark:", error);
      alert(`Failed to add bookmark: ${error.message}\nDetails: ${JSON.stringify(error)}`);
    } else {
      console.log("Bookmark added successfully:", data);
      alert(`Bookmark added successfully!\nTitle: ${title}\nURL: ${url}`);
      setTitle("");
      setUrl("");
    }
  };

  // 4️⃣ Delete a bookmark
  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("bookmarks").delete().eq("id", id);
    if (error) console.error("Failed to delete:", error);
  };

  if (loading) return <p className="p-8">Loading...</p>;

  if (!user) {
    return (
      <div className="p-8 max-w-3xl mx-auto text-center">
        <h1 className="text-3xl font-bold mb-6">Smart Bookmark App</h1>
        <p className="text-gray-600 mb-8">Please sign in to manage your bookmarks</p>
        <AuthButton />
      </div>
    );
  }

  return (
    <div className="p-8 max-w-3xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">Welcome, {user.email}</h1>
        <AuthButton />
      </div>

      {/* Add Bookmark Form */}
      <div className="mb-6 flex gap-2">
        <input
          className="border p-2 flex-1"
          placeholder="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          className="border p-2 flex-1"
          placeholder="URL"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button
          className="bg-blue-500 text-white px-4 rounded"
          onClick={handleAdd}
        >
          Add
        </button>
      </div>

      {/* Bookmark List */}
      <ul>
        {bookmarks.map((b) => (
          <li key={b.id} className="mb-2 flex justify-between items-center">
            <a href={b.url} target="_blank" rel="noopener noreferrer" className="underline text-blue-600">
              {b.title} ({b.url})
            </a>
            <button
              className="text-red-500 ml-4"
              onClick={() => handleDelete(b.id)}
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

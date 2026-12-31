'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '../../lib/supabase'
import { Trophy, UserPlus, ArrowLeft, ArrowRight, Check } from 'lucide-react'

const CATEGORIES = [
  { key: 'song', label: 'Songs' },
  { key: 'movie', label: 'Movie' },
  { key: 'activity', label: 'Activity' },
  { key: 'sweet_treat', label: 'Sweet Treat' },
  { key: 'hungry', label: 'Hungry' },
]

export default function NewSession() {
  const router = useRouter()

  const [step, setStep] = useState(0) // 0 = Setup, 1-5 = Categories, 6 = Review
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0])
  const [members, setMembers] = useState([])
  const [selectedMemberIds, setSelectedMemberIds] = useState([])
  const [guestName, setGuestName] = useState('')
  const [addingGuest, setAddingGuest] = useState(false)

  // entries[categoryKey][memberId] = suggestion text
  const [entries, setEntries] = useState({
    song: {},
    movie: {},
    activity: {},
    sweet_treat: {},
    hungry: {},
  })
  // winners[categoryKey] = memberId
  const [winners, setWinners] = useState({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

useEffect(() => {
    async function loadMembers() {
      const { data, error: fetchError } = await supabase
        .from('members')
        .select('*')
        .order('name', { ascending: true })

      if (fetchError) {
        setError('Could not load members: ' + fetchError.message)
        return
      }

      if (data && data.length > 0) {
        // Put core members first, then guests
        const sorted = [...data].sort(
          (a, b) => Number(Boolean(b.is_core)) - Number(Boolean(a.is_core))
        )
        setMembers(sorted)
        setSelectedMemberIds(
          sorted.filter((m) => m.is_core !== false).map((m) => m.id)
        )
      } else {
        setError('No members found in the Supabase "members" table.')
      }
    }
    loadMembers()
  }, [])

  const selectedMembers = members.filter((m) => selectedMemberIds.includes(m.id))

  const toggleMember = (id) => {
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  const handleAddGuest = async () => {
    const trimmed = guestName.trim()
    if (!trimmed) return
    setAddingGuest(true)
    setError('')

    const existing = members.find(
      (m) => m.name.toLowerCase() === trimmed.toLowerCase()
    )
    if (existing) {
      if (!selectedMemberIds.includes(existing.id)) {
        setSelectedMemberIds((prev) => [...prev, existing.id])
      }
      setGuestName('')
      setAddingGuest(false)
      return
    }

    const { data, error: insertError } = await supabase
      .from('members')
      .insert({ name: trimmed, is_core: false })
      .select()
      .single()

    if (insertError) {
      setError('Could not add guest: ' + insertError.message)
    } else if (data) {
      setMembers((prev) => [...prev, data])
      setSelectedMemberIds((prev) => [...prev, data.id])
      setGuestName('')
    }
    setAddingGuest(false)
  }

  const updateEntry = (catKey, memberId, value) => {
    setEntries((prev) => ({
      ...prev,
      [catKey]: {
        ...prev[catKey],
        [memberId]: value,
      },
    }))
  }

  const handleSave = async () => {
    setSaving(true)
    setError('')

    // 1. Create the session
    const { data: session, error: sessionError } = await supabase
      .from('sessions')
      .insert({ date })
      .select()
      .single()

    if (sessionError) {
      setError('Could not create session: ' + sessionError.message)
      setSaving(false)
      return
    }

    // 2. Build all grid entries
    const rowsToInsert = []
    for (const cat of CATEGORIES) {
      const catEntries = entries[cat.key] || {}
      for (const member of selectedMembers) {
        const suggestion = (catEntries[member.id] || '').trim()
        if (!suggestion) continue
        rowsToInsert.push({
          session_id: session.id,
          member_id: member.id,
          category: cat.key,
          suggestion,
          is_winner: winners[cat.key] === member.id,
        })
      }
    }

    if (rowsToInsert.length === 0) {
      setError('Please enter at least one suggestion before saving.')
      setSaving(false)
      return
    }

    const { error: entriesError } = await supabase
      .from('grid_entries')
      .insert(rowsToInsert)

    if (entriesError) {
      setError('Could not save entries: ' + entriesError.message)
      setSaving(false)
      return
    }

    router.push(`/session/${session.id}`)
    router.refresh()
  }

  const currentCategory = step >= 1 && step <= 5 ? CATEGORIES[step - 1] : null

  return (
    <div className="p-4 max-w-md mx-auto pb-28">
      {/* Top Bar */}
      <header className="flex items-center justify-between py-4 mb-2">
        <Link href="/" className="text-brand font-bold flex items-center gap-1">
          <ArrowLeft className="w-4 h-4" /> Home
        </Link>
        <span className="text-sm font-semibold text-gray-500">
          {step === 0 ? 'Setup' : step <= 5 ? `Step ${step} of 5` : 'Review'}
        </span>
      </header>

      {/* Progress Bar */}
      <div className="w-full h-2 bg-gray-200 rounded-full mb-6 overflow-hidden">
        <div
          className="h-full bg-brand transition-all duration-300"
          style={{ width: `${(step / 6) * 100}%` }}
        />
      </div>

      {error && (
        <div className="bg-red-50 text-red-700 text-sm p-3 rounded-xl mb-4 border border-red-200">
          {error}
        </div>
      )}

      {/* STEP 0: Date & Players */}
      {step === 0 && (
        <section className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold text-dark">New SMASH</h1>
            <p className="text-sm text-gray-500 mt-1">
              Pick the date and who is playing.
            </p>
          </div>

          <div>
            <label className="block text-sm font-bold mb-2">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full border border-gray-300 rounded-xl px-4 py-3 text-dark focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <div>
            <label className="block text-sm font-bold mb-2">Who is playing?</label>
            <div className="space-y-2">
              {members.map((member) => {
                const checked = selectedMemberIds.includes(member.id)
                return (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => toggleMember(member.id)}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-xl border transition-colors ${
                      checked
                        ? 'border-brand bg-orange-50 text-dark font-semibold'
                        : 'border-gray-200 bg-white text-gray-600'
                    }`}
                  >
                    <span>
                      {member.name}{' '}
                      {!member.is_core && (
                        <span className="text-xs text-gray-400 font-normal ml-1">
                          (Guest)
                        </span>
                      )}
                    </span>
                    <div
                      className={`w-5 h-5 rounded flex items-center justify-center ${
                        checked ? 'bg-brand text-white' : 'border border-gray-300'
                      }`}
                    >
                      {checked && <Check className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="pt-2 border-t border-gray-100">
            <label className="block text-sm font-bold mb-2">Add a Guest</label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Guest name"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddGuest()}
                className="flex-1 border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
              />
              <button
                type="button"
                onClick={handleAddGuest}
                disabled={addingGuest}
                className="bg-dark text-white px-4 py-2.5 rounded-xl font-bold text-sm flex items-center gap-1 disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" /> Add
              </button>
            </div>
          </div>
        </section>
      )}

      {/* STEPS 1-5: Category Entry */}
      {currentCategory && (
        <section className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4">
          <div>
            <h1 className="text-2xl font-extrabold text-dark">
              {currentCategory.label}
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Enter each option and tap the trophy for the winner.
            </p>
          </div>

          <div className="space-y-3">
            {selectedMembers.map((member) => {
              const isWinner = winners[currentCategory.key] === member.id
              return (
                <div key={member.id} className="space-y-1">
                  <label className="text-xs font-bold text-gray-500 uppercase tracking-wide">
                    {member.name}
                  </label>
                  <div className="flex gap-2 items-center">
                    <input
                      type="text"
                      placeholder={`${member.name}'s pick`}
                      value={entries[currentCategory.key]?.[member.id] || ''}
                      onChange={(e) =>
                        updateEntry(currentCategory.key, member.id, e.target.value)
                      }
                      className={`flex-1 border rounded-xl px-4 py-3 text-dark focus:outline-none focus:ring-2 focus:ring-brand ${
                        isWinner ? 'border-yellow-400 bg-yellow-50' : 'border-gray-300'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setWinners((prev) => ({
                          ...prev,
                          [currentCategory.key]:
                            prev[currentCategory.key] === member.id
                              ? null
                              : member.id,
                        }))
                      }
                      title="Mark as winner"
                      className={`w-12 h-12 rounded-xl flex items-center justify-center border transition-colors ${
                        isWinner
                          ? 'bg-yellow-400 border-yellow-400 text-white shadow-sm'
                          : 'bg-gray-50 border-gray-200 text-gray-400'
                      }`}
                    >
                      <Trophy className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* STEP 6: Review */}
      {step === 6 && (
        <section className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 space-y-4">
          <div>
            <h1 className="text-2xl font-extrabold text-dark">Review Winners</h1>
            <p className="text-sm text-gray-500 mt-1">{date}</p>
          </div>

          <div className="space-y-3">
            {CATEGORIES.map((cat) => {
              const winnerId = winners[cat.key]
              const winnerMember = members.find((m) => m.id === winnerId)
              const winnerText = winnerId
                ? entries[cat.key]?.[winnerId]
                : null

              return (
                <div
                  key={cat.key}
                  className="p-3 rounded-xl bg-gray-50 border border-gray-100 flex justify-between items-center"
                >
                  <div>
                    <div className="text-xs font-bold text-gray-400 uppercase">
                      {cat.label}
                    </div>
                    <div className="font-bold text-dark">
                      {winnerText || 'No winner selected'}
                    </div>
                  </div>
                  {winnerMember && (
                    <span className="text-sm font-semibold text-brand bg-orange-50 px-3 py-1 rounded-lg">
                      {winnerMember.name}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* Bottom Navigation */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-4">
        <div className="max-w-md mx-auto flex gap-3">
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="px-5 py-3 rounded-xl border border-gray-300 font-bold text-dark"
            >
              Back
            </button>
          )}

          {step < 6 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              disabled={step === 0 && selectedMemberIds.length === 0}
              className="flex-1 bg-brand text-white py-3 rounded-xl font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {step === 0
                ? 'Start Entry'
                : step === 5
                ? 'Review Winners'
                : 'Next Category'}
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex-1 bg-brand text-white py-3 rounded-xl font-bold disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save SMASH'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

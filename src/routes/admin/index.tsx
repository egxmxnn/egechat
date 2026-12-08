import { useState } from 'react'
import { createFileRoute, redirect, useNavigate, Link } from '@tanstack/react-router'
import {
  Ban,
  Crown,
  DoorOpen,
  ExternalLink,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Users,
  CheckCircle2,
} from 'lucide-react'
import { toast } from 'sonner'

import { Logo } from '@/components/chat/logo'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { getVerifiedMe, logoutUser } from '@/lib/auth.functions'
import {
  adminBanUser,
  adminDeleteRoom,
  adminListRooms,
  adminListUsers,
  type AdminUser,
} from '@/lib/admin.functions'

export const Route = createFileRoute('/admin/')(({
  loader: async () => {
    const me = await getVerifiedMe()
    if (!me) throw redirect({ to: '/giris' })
    if (!me.isSuperAdmin) throw redirect({ to: '/' })
    const [rooms, users] = await Promise.all([adminListRooms(), adminListUsers()])
    return { me, rooms, users }
  },
  component: AdminPanel,
}))

type BanTarget = { user: AdminUser; action: 'ban' | 'unban' }

function AdminPanel() {
  const { me, rooms: initialRooms, users: initialUsers } = Route.useLoaderData()
  const navigate = useNavigate()
  const [rooms, setRooms] = useState(initialRooms)
  const [users, setUsers] = useState(initialUsers)
  const [loading, setLoading] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<{ code: string; name: string } | null>(null)
  const [banTarget, setBanTarget] = useState<BanTarget | null>(null)
  const [banLoading, setBanLoading] = useState(false)

  async function refresh() {
    setLoading(true)
    try {
      const [r, u] = await Promise.all([adminListRooms(), adminListUsers()])
      setRooms(r)
      setUsers(u)
    } finally {
      setLoading(false)
    }
  }

  async function handleDelete(code: string) {
    try {
      await adminDeleteRoom({ data: { code } })
      setRooms((prev) => prev.filter((r) => r.code !== code))
      toast.success('Oda silindi.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Silinemedi.')
    }
    setDeleteTarget(null)
  }

  async function handleBan() {
    if (!banTarget) return
    setBanLoading(true)
    try {
      await adminBanUser({ data: { userId: banTarget.user.id, ban: banTarget.action === 'ban' } })
      setUsers((prev) =>
        prev.map((u) =>
          u.id === banTarget.user.id ? { ...u, isBanned: banTarget.action === 'ban' } : u,
        ),
      )
      toast.success(
        banTarget.action === 'ban'
          ? `${banTarget.user.username} banlandı.`
          : `${banTarget.user.username}'nin banı kaldırıldı.`,
      )
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'İşlem başarısız.')
    } finally {
      setBanLoading(false)
      setBanTarget(null)
    }
  }

  async function handleLogout() {
    await logoutUser()
    await navigate({ to: '/giris' })
  }

  const bannedCount = users.filter((u) => u.isBanned).length

  return (
    <div className="discord-bg min-h-screen">
      {/* Header */}
      <header className="border-b bg-card/80 backdrop-blur sticky top-0 z-10">
        <div className="mx-auto max-w-5xl px-4 py-3 flex items-center gap-3">
          <Logo />
          <div className="flex items-center gap-2 ml-2 text-sm">
            <Shield className="size-4 text-primary" />
            <span className="font-semibold">Süper Yönetici Paneli</span>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="text-sm text-muted-foreground hidden sm:block">
              <Crown className="size-3 inline mr-1 text-amber-500" />
              {me.username}
            </span>
            <Button variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="size-4" /> Çıkış
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        {/* Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <p className="text-xs text-muted-foreground mb-1">Toplam Oda</p>
            <p className="text-3xl font-bold text-primary">{rooms.length}</p>
          </div>
          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <p className="text-xs text-muted-foreground mb-1">Yöneticili Oda</p>
            <p className="text-3xl font-bold text-primary">
              {rooms.filter((r) => r.adminClientId).length}
            </p>
          </div>
          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <p className="text-xs text-muted-foreground mb-1">Kayıtlı Kullanıcı</p>
            <p className="text-3xl font-bold text-primary">{users.length}</p>
          </div>
          <div className="rounded-xl border bg-card p-4 shadow-sm">
            <p className="text-xs text-muted-foreground mb-1">Banlı Kullanıcı</p>
            <p className="text-3xl font-bold text-destructive">{bannedCount}</p>
          </div>
        </div>

        {/* Room list */}
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-lg flex items-center gap-2">
            <Users className="size-5" /> Bu Tarayıcıdaki Odalar
          </h2>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
              <RefreshCw className={loading ? 'animate-spin size-4' : 'size-4'} />
              Yenile
            </Button>
            <Button size="sm" asChild>
              <Link to="/">
                <Plus className="size-4" /> Yeni Oda
              </Link>
            </Button>
          </div>
        </div>

        {rooms.length === 0 ? (
          <div className="rounded-xl border bg-card p-12 text-center text-muted-foreground">
            <DoorOpen className="size-12 mx-auto mb-3 opacity-30" />
            <p>Henüz hiç oda yok.</p>
          </div>
        ) : (
          <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Oda</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden sm:table-cell">
                    Kod
                  </th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden md:table-cell">
                    Oluşturuldu
                  </th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">
                    İşlemler
                  </th>
                </tr>
              </thead>
              <tbody>
                {rooms.map((room) => (
                  <tr key={room.code} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3">
                      <span className="mr-2 text-lg">{room.emoji}</span>
                      <span className="font-medium">{room.name}</span>
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell">
                      <code className="bg-muted rounded px-1.5 py-0.5 text-xs font-mono">
                        {room.code}
                      </code>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell text-muted-foreground">
                      {new Date(room.createdAt).toLocaleDateString('tr-TR')}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="icon-sm" asChild title="Odaya katıl">
                          <Link to="/oda/$code" params={{ code: room.code }}>
                            <ExternalLink className="size-4" />
                          </Link>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          title="Sil"
                          onClick={() => setDeleteTarget({ code: room.code, name: room.name })}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Registered users */}
        <div className="flex items-center justify-between mt-10 mb-4">
          <h2 className="font-semibold text-lg flex items-center gap-2">
            <Shield className="size-5" /> Kayıtlı Kullanıcılar
          </h2>
        </div>
        <div className="rounded-xl border bg-card overflow-hidden shadow-sm">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                <th className="px-4 py-3 text-left font-medium text-muted-foreground">Kullanıcı adı</th>
                <th className="px-4 py-3 text-left font-medium text-muted-foreground">Rol</th>
                <th className="px-4 py-3 text-left font-medium text-muted-foreground hidden sm:table-cell">
                  Kayıt tarihi
                </th>
                <th className="px-4 py-3 text-left font-medium text-muted-foreground">İşlemler</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr
                  key={u.id}
                  className={`border-b last:border-0 transition-colors ${
                    u.isBanned ? 'bg-destructive/5 hover:bg-destructive/10' : 'hover:bg-muted/30'
                  }`}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className={`font-medium ${u.isBanned ? 'line-through text-muted-foreground' : ''}`}>
                        {u.username}
                      </span>
                      {u.isBanned && (
                        <Badge variant="destructive" className="text-[10px] px-1.5 py-0">
                          Banlı
                        </Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {u.isAdmin ? (
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <Crown className="size-3" /> Yönetici
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Üye</span>
                    )}
                  </td>
                  <td className="px-4 py-3 hidden sm:table-cell text-muted-foreground">
                    {u.createdAt.toLocaleDateString('tr-TR')}
                  </td>
                  <td className="px-4 py-3">
                    {!u.isAdmin && u.id !== me.id && (
                      u.isBanned ? (
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-xs h-7 gap-1"
                          onClick={() => setBanTarget({ user: u, action: 'unban' })}
                        >
                          <CheckCircle2 className="size-3" /> Banı Kaldır
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs h-7 gap-1 text-destructive hover:text-destructive hover:bg-destructive/10"
                          onClick={() => setBanTarget({ user: u, action: 'ban' })}
                        >
                          <Ban className="size-3" /> Banla
                        </Button>
                      )
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </main>

      {/* Delete confirm dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Odayı sil?</DialogTitle>
            <DialogDescription>
              <strong>{deleteTarget?.name}</strong> odası ve tüm mesajları kalıcı olarak silinecek.
              Bu işlem geri alınamaz.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              İptal
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteTarget && handleDelete(deleteTarget.code)}
            >
              Evet, sil
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Ban confirm dialog */}
      <Dialog open={!!banTarget} onOpenChange={(o) => !o && setBanTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {banTarget?.action === 'ban' ? 'Kullanıcıyı banla?' : 'Banı kaldır?'}
            </DialogTitle>
            <DialogDescription>
              {banTarget?.action === 'ban' ? (
                <>
                  <strong>{banTarget.user.username}</strong> kullanıcısı sisteme giremeyecek.
                  İstersen sonradan banı kaldırabilirsin.
                </>
              ) : (
                <>
                  <strong>{banTarget?.user.username}</strong> kullanıcısının banı kaldırılacak
                  ve tekrar giriş yapabilecek.
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBanTarget(null)} disabled={banLoading}>
              İptal
            </Button>
            <Button
              variant={banTarget?.action === 'ban' ? 'destructive' : 'default'}
              onClick={handleBan}
              disabled={banLoading}
            >
              {banTarget?.action === 'ban' ? (
                <><Ban className="size-4" /> Evet, banla</>
              ) : (
                <><CheckCircle2 className="size-4" /> Banı kaldır</>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

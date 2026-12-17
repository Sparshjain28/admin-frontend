import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/contexts/AuthContext';
import { api } from '@/lib/api';
import { REJOIN_PREFERENCE_LABELS, ROLE_LABELS, type RejoinPreference, type UserRole } from '@/lib/auth';

type Decision = 'approved' | 'rejected';

interface ReactivationRequest {
  id: number;
  user_id: string | null;
  full_name: string | null;
  role: UserRole;
  status: 'pending' | Decision | 'cancelled';
  created_at: string;
  rejoin_preference: RejoinPreference | null;
}

const ENDPOINT = '/users/reactivation-requests';
const STATUS_LABELS = { pending: 'Pending', approved: 'Approved', rejected: 'Declined', cancelled: 'Closed' };

export default function ReactivationRequests() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const linkedRequest = params.get('request');
  const { data: requests = [], isLoading, isError, refetch } = useQuery<ReactivationRequest[]>({
    queryKey: ['reactivation-requests', user?.id, linkedRequest],
    queryFn: () => api.get(linkedRequest ? `${ENDPOINT}?${new URLSearchParams({ request: linkedRequest })}` : ENDPOINT),
    enabled: !!user?.id,
    refetchInterval: 30000,
  });

  const review = useMutation({
    mutationFn: ({ id, decision }: { id: number; decision: Decision }) => api.patch(`${ENDPOINT}/${id}`, { decision }),
    onSuccess: (_, { decision }) => {
      toast.success(decision === 'approved' ? 'Account reactivated' : 'Request declined');
      for (const key of ['team-hierarchy', 'inactive-users', 'users-hierarchy', 'notifications']) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
    onError: (error: Error) => toast.error(error.message),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['reactivation-requests'] }),
  });

  const decide = (request: ReactivationRequest, decision: Decision) => {
    const name = request.full_name || request.user_id || 'this user';
    const question = decision === 'approved'
      ? (request.rejoin_preference === 'individual_dsa'
          ? `Reactivate ${name} as an Individual Executive under the configured Sales Manager?`
          : `Reactivate ${name}'s account?`)
      : `Decline the request from ${name}?`;
    if (window.confirm(question)) review.mutate({ id: request.id, decision });
  };

  return (
    <section className="mx-auto max-w-3xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-foreground">Reactivation requests</h1>
        <Button asChild variant="outline">
          <Link to="/users">User management</Link>
        </Button>
      </header>

      {isLoading && <p className="text-sm text-muted-foreground" role="status">Loading requests…</p>}
      {isError && (
        <div role="alert" className="flex items-center gap-3 text-sm text-destructive">
          Could not load requests.
          <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button>
        </div>
      )}
      {!isLoading && !isError && (
        <div className="space-y-3">
          {linkedRequest && !requests.some(request => String(request.id) === linkedRequest) && (
            <p className="text-sm text-muted-foreground">This request is no longer assigned to you.</p>
          )}
          {!requests.length && <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">No pending reactivation requests.</p>}
          {requests.map(request => (
            <article key={request.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-card p-4">
              <div className="min-w-0">
                <h2 className="break-words font-semibold text-foreground">{request.full_name || request.user_id || 'User'}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {[request.user_id, ROLE_LABELS[request.role] || request.role].filter(Boolean).join(' · ')}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Requested {new Date(request.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                </p>
                {request.rejoin_preference && (
                  <p className="mt-2 text-sm text-foreground">
                    <span className="font-medium">Rejoin preference</span> · {REJOIN_PREFERENCE_LABELS[request.rejoin_preference]}
                  </p>
                )}
                {request.rejoin_preference === 'individual_dsa' && request.status === 'pending' && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Approving will set role to Executive under the configured Sales Manager (removed from old DSA / BM).
                  </p>
                )}
              </div>
              {request.status === 'pending' ? (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" disabled={review.isPending} onClick={() => decide(request, 'rejected')}>Reject</Button>
                  <Button size="sm" disabled={review.isPending} onClick={() => decide(request, 'approved')}>Approve</Button>
                </div>
              ) : <span className="rounded-full bg-muted px-3 py-1 text-sm font-medium text-foreground">{STATUS_LABELS[request.status]}</span>}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

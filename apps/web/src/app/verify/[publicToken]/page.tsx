import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

type VerifyPayload = {
  certificateNumber: string;
  courseName: string;
  organizationName: string;
  learnerName: string;
  issuedAt: string;
};

async function loadCertificate(publicToken: string): Promise<VerifyPayload | null> {
  try {
    const res = await fetch(`${API_BASE}/public/certificates/${publicToken}`, {
      next: { revalidate: 60 },
    });
    if (!res.ok) return null;
    return res.json() as Promise<VerifyPayload>;
  } catch {
    return null;
  }
}

export default async function VerifyCertificatePage({
  params,
}: {
  params: Promise<{ publicToken: string }>;
}) {
  const { publicToken } = await params;
  const data = await loadCertificate(publicToken);

  return (
    <main className="mx-auto flex min-h-screen max-w-lg items-center px-4 py-16">
      <Card className="w-full">
        <CardHeader>
          <CardTitle>Certificate verification</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          {!data && (
            <p className="text-muted-foreground">
              This certificate could not be found or is not yet issued.
            </p>
          )}
          {data && (
            <dl className="space-y-2">
              <div>
                <dt className="text-muted-foreground">Learner</dt>
                <dd className="font-medium">{data.learnerName}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Course</dt>
                <dd>{data.courseName}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Organization</dt>
                <dd>{data.organizationName}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Certificate number</dt>
                <dd>{data.certificateNumber}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Issued</dt>
                <dd>{new Date(data.issuedAt).toLocaleDateString()}</dd>
              </div>
            </dl>
          )}
        </CardContent>
      </Card>
    </main>
  );
}

import { PageHeader, Skeleton, SkeletonRegion } from '@/components/admin/ui';

export default function CargandoFeed() {
  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader title="Comunidad" description="Moderación de publicaciones del feed de comunidad." />
      <SkeletonRegion
        loading
        label="publicaciones del feed"
        className="space-y-4 lg:space-y-5"
        skeleton={
          <>
            <Skeleton className="h-11 w-full max-w-xl rounded-field" />
            <div className="space-y-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-20 w-full rounded-card" />
              ))}
            </div>
          </>
        }
      >
        {null}
      </SkeletonRegion>
    </div>
  );
}

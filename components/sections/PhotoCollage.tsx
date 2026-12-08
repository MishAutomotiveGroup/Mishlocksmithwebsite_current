type Photo = { src: string; alt: string };

export default function PhotoCollage({ featuredPhotos }: { featuredPhotos?: readonly [Photo, Photo] }) {
  return (
    <div className={`grid grid-cols-2 ${featuredPhotos ? "gap-3 md:gap-4" : "gap-2 md:gap-3"}`}>
      {featuredPhotos?.map(({ src, alt }) => (
        <img
          key={src}
          src={src}
          alt={alt}
          width={900}
          height={900}
          className="aspect-square w-full rounded-lg object-cover"
          loading="lazy"
        />
      ))}
      <div className="col-span-2 aspect-[4/3] overflow-hidden rounded-lg sm:col-span-1">
        <img
          src="/images/job7.png"
          alt="Technician working on a vehicle door lock"
          className="w-full h-full object-cover object-top"
          loading="eager"
        />
      </div>
      <div className="col-span-2 aspect-[4/3] overflow-hidden rounded-lg sm:col-span-1">
        <img
          src="/images/job5.png"
          alt="Technician working on a vehicle door"
          className="w-full h-full object-cover object-top"
          loading="lazy"
        />
      </div>
    </div>
  );
}

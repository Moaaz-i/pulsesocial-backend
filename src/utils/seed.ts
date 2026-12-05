import { connectDB, disconnectDB } from '../config';
import { AuthProvider, FollowStatus, ProfileVisibility } from '../constants';
import {
  Bookmark,
  Comment,
  Conversation,
  Event,
  Follow,
  Message,
  Notification,
  Post,
  Reaction,
  type ReactionType,
  Story,
  User,
} from '../models';

const SAMPLE_USERS = [
  {
    fullName: 'Sara Mansour',
    username: 'sara_ui',
    email: 'sara@pulse.local',
    bio: 'Product Designer crafting clean editorial interfaces & design systems.',
    location: 'Cairo, Egypt',
    website: 'https://sara.design',
    pronouns: 'she/her',
    interests: ['design', 'uiux', 'tailwind', 'typography'],
    isVerified: true,
    accountType: 'creator' as const,
    visibility: ProfileVisibility.PUBLIC,
  },
  {
    fullName: 'Omar Khaled',
    username: 'omar_ts',
    email: 'omar@pulse.local',
    bio: 'TypeScript & Distributed Systems Engineer. Coffee-driven.',
    location: 'Alexandria, Egypt',
    website: 'https://omarkhaled.dev',
    pronouns: 'he/him',
    interests: ['typescript', 'nodejs', 'mongodb', 'architecture'],
    isVerified: true,
    accountType: 'creator' as const,
    visibility: ProfileVisibility.PUBLIC,
  },
  {
    fullName: 'Laila Hassan',
    username: 'laila_codes',
    email: 'laila@pulse.local',
    bio: 'Full-stack Next.js & Node.js developer. Building open-source tools.',
    location: 'Dubai, UAE',
    pronouns: 'she/her',
    interests: ['nextjs', 'react', 'typescript', 'opensource'],
    isVerified: true,
    accountType: 'creator' as const,
    visibility: ProfileVisibility.PUBLIC,
  },
  {
    fullName: 'Youssef Nabil',
    username: 'youssef_sec',
    email: 'youssef@pulse.local',
    bio: 'AppSec researcher. Private account — send a request to connect.',
    location: 'Riyadh, KSA',
    pronouns: 'he/him',
    interests: ['security', 'cryptography', 'backend'],
    isVerified: false,
    accountType: 'personal' as const,
    visibility: ProfileVisibility.PRIVATE,
  },
  {
    fullName: 'Nour El-Din',
    username: 'nour_ai',
    email: 'nour@pulse.local',
    bio: 'ML Engineer exploring LLM agents and real-time voice interfaces.',
    location: 'Cairo, Egypt',
    pronouns: 'they/them',
    interests: ['ai', 'llm', 'python', 'websockets'],
    isVerified: true,
    accountType: 'creator' as const,
    visibility: ProfileVisibility.PUBLIC,
  },
  {
    fullName: 'Hana Tarek',
    username: 'hana_photo',
    email: 'hana@pulse.local',
    bio: 'Street & architecture photographer. Capturing light and shadows.',
    location: 'Beirut, Lebanon',
    pronouns: 'she/her',
    interests: ['photography', 'art', 'travel'],
    isVerified: false,
    accountType: 'personal' as const,
    visibility: ProfileVisibility.PRIVATE,
  },
  {
    fullName: 'Karim Adel',
    username: 'karim_devops',
    email: 'karim@pulse.local',
    bio: 'Kubernetes, Docker, and zero-downtime deployments.',
    location: 'Berlin, Germany',
    pronouns: 'he/him',
    interests: ['devops', 'docker', 'cloud', 'linux'],
    isVerified: false,
    accountType: 'personal' as const,
    visibility: ProfileVisibility.PUBLIC,
  },
  {
    fullName: 'Mariam Sami',
    username: 'mariam_pm',
    email: 'mariam@pulse.local',
    bio: 'Technical Product Manager. Turning chaotic ideas into shipped products.',
    location: 'London, UK',
    pronouns: 'she/her',
    interests: ['product', 'design', 'growth', 'startups'],
    isVerified: true,
    accountType: 'business' as const,
    visibility: ProfileVisibility.PUBLIC,
  },
];

const SAMPLE_POSTS = [
  {
    authorIdx: 1,
    content:
      'Hot take: TypeScript strict mode + Zod at the API boundary eliminates 80% of runtime bugs before they ever hit production. #typescript #backend',
    locationTag: 'Alexandria, Egypt',
    isPinned: true,
  },
  {
    authorIdx: 0,
    content:
      'Clean editorial UI > boxed SaaS cards. Whitespace, crisp hairline dividers, and great typography let the content breathe. #design #uiux',
    locationTag: 'Cairo, Egypt',
  },
  {
    authorIdx: 2,
    content:
      'Which frontend stack are you shipping with in 2026? Vote below 👇 #nextjs #react #typescript',
    pollOptions: ['Next.js + Tailwind', 'React + Vite', 'Remix / React Router', 'SvelteKit'],
  },
  {
    authorIdx: 4,
    content:
      'Experimenting with real-time WebSocket rooms and deterministic ranking engines today. Latency under 40ms feels like magic. #ai #websockets',
  },
  {
    authorIdx: 6,
    content:
      'Security reminder: always validate file uploads by inspecting binary magic bytes on the server—never trust file extensions or Content-Type headers alone! #security #devops',
  },
  {
    authorIdx: 7,
    content:
      'Shipped PulseSocial global redesign today: Stories, Pulse Videos, Communities, Creator Studio, RTL Arabic & LTR English, and real-time notifications! #product #startups',
  },
  {
    authorIdx: 1,
    content:
      'Who else loves MongoDB TTL indexes for OTPs and refresh token sessions? Zero cron jobs needed to clean up expired records. #mongodb #nodejs',
  },
  {
    authorIdx: 0,
    content:
      'Quick poll for designers: Do you prefer pure #000000 OLED dark mode or #09090b charcoal? #design #typography',
    pollOptions: ['Pure #000000 OLED', 'Soft #09090b Charcoal', 'Light Mode All Day'],
  },
  {
    authorIdx: 2,
    content:
      'Silent token refresh with Axios request queuing is one of those small UX details users never notice—until it is missing. #nextjs #opensource',
  },
  {
    authorIdx: 4,
    content:
      'Good morning builders! What are you shipping this weekend? Drop a comment below 👇 #ai #startups',
  },
];

const NATURE_VIDEO_POSTS = [
  {
    authorIdx: 0,
    content:
      'شلال هادئ وسط الغابة الخضراء — لحظة صفاء واسترخاء في أحضان الطبيعة 🌿💧 #nature #waterfall #forest',
    videoUrl: 'https://assets.mixkit.co/videos/2213/2213-720.mp4',
    locationTag: 'Plitvice Lakes, Croatia',
  },
  {
    authorIdx: 2,
    content:
      'طريق جبلي ساحر وسط القمم والغيوم — رحلة في قلب الطبيعة الخلابة ⛰️🚗 #nature #mountains #roadtrip',
    videoUrl: 'https://assets.mixkit.co/videos/41576/41576-720.mp4',
    locationTag: 'Swiss Alps',
  },
  {
    authorIdx: 1,
    content:
      'مروج خضراء شاسعة تحت سماء صافية — هدوء الريف الذي يجدد الطاقة 🌾☀️ #nature #meadow #peaceful',
    videoUrl: 'https://assets.mixkit.co/videos/4075/4075-720.mp4',
    locationTag: 'Tuscany, Italy',
  },
  {
    authorIdx: 4,
    content:
      'تحليق جوي فوق جدول مائي صخري رقراق وسط الطبيعة البكر 🌊🏞️ #nature #river #drone',
    videoUrl: 'https://assets.mixkit.co/videos/51585/51585-720.mp4',
    locationTag: 'Scottish Highlands',
  },
  {
    authorIdx: 7,
    content:
      'أزهار الربيع الوردية تتفتح مع نسيم الصباح 🌸✨ #nature #flowers #spring',
    videoUrl: 'https://assets.mixkit.co/videos/1186/1186-720.mp4',
    locationTag: 'Kyoto, Japan',
  },
];

const SAMPLE_COMMENTS = [
  '100% agree! Zod + TypeScript is unbeatable.',
  'The new editorial layout feels so much cleaner!',
  'Magic bytes validation is a must-have in every backend.',
  'Working on a real-time chat & WebRTC module right now!',
  'TTL indexes saved me so much boilerplate.',
  'Couldn’t agree more on silent token refresh.',
  'Keep shipping! 🔥',
  'Great insight, thanks for sharing!',
];

const REACTION_POOL: ReactionType[] = ['like', 'love', 'haha', 'wow'];

async function seed(): Promise<void> {
  await connectDB();
  console.log('🌱 Updating PulseSocial database with full demo data...');

  const users = [];
  for (const item of SAMPLE_USERS) {
    let user = await User.findOne({ username: item.username });
    if (!user) {
      user = await User.create({
        ...item,
        password: 'Password123!',
        provider: AuthProvider.LOCAL,
        isEmailVerified: true,
      });
    } else {
      user.pronouns = item.pronouns;
      user.interests = item.interests;
      user.isVerified = item.isVerified;
      user.accountType = item.accountType;
      user.bio = item.bio;
      await user.save();
    }
    users.push(user);
  }
  console.log(`✅ Ensured ${users.length} sample users (password: Password123!)`);

  // Ensure follow relationships
  const existingFollows = await Follow.countDocuments({
    follower: { $in: users.map((u) => u._id) },
  });

  if (existingFollows === 0) {
    const pairs: Array<[number, number, FollowStatus]> = [
      [0, 1, FollowStatus.ACCEPTED],
      [0, 2, FollowStatus.ACCEPTED],
      [1, 0, FollowStatus.ACCEPTED],
      [1, 2, FollowStatus.ACCEPTED],
      [2, 0, FollowStatus.ACCEPTED],
      [2, 4, FollowStatus.ACCEPTED],
      [4, 1, FollowStatus.ACCEPTED],
      [6, 1, FollowStatus.ACCEPTED],
      [7, 0, FollowStatus.ACCEPTED],
      [0, 3, FollowStatus.PENDING],
      [1, 5, FollowStatus.PENDING],
    ];

    for (const [fIdx, tIdx, status] of pairs) {
      await Follow.create({
        follower: users[fIdx]._id,
        following: users[tIdx]._id,
        status,
      });
      if (status === FollowStatus.ACCEPTED) {
        await User.findByIdAndUpdate(users[fIdx]._id, { $inc: { followingCount: 1 } });
        await User.findByIdAndUpdate(users[tIdx]._id, { $inc: { followersCount: 1 } });
      }
    }
    console.log('✅ Seeded follow relationships');
  }

  // Ensure posts (including polls, hashtags, drafts)
  const existingPolls = await Post.countDocuments({ postType: 'poll' });
  if (existingPolls === 0) {
    const createdPosts = [];
    for (let i = 0; i < SAMPLE_POSTS.length; i++) {
      const p = SAMPLE_POSTS[i];
      const hashtags = Array.from(
        new Set(
          (p.content.match(/#([a-zA-Z0-9_]+)/g) ?? []).map((t) => t.slice(1).toLowerCase())
        )
      );

      const post = await Post.create({
        author: users[p.authorIdx]._id,
        postType: p.pollOptions ? 'poll' : 'text',
        content: p.content,
        hashtags,
        locationTag: p.locationTag ?? '',
        isPinned: Boolean(p.isPinned),
        poll: p.pollOptions
          ? {
              options: p.pollOptions.map((text, optIdx) => ({
                text,
                votes: users.slice(0, Math.max(1, 3 - optIdx)).map((u) => u._id),
              })),
            }
          : undefined,
        visibility: 'public',
        status: 'published',
        viewsCount: 120 + i * 37,
        createdAt: new Date(Date.now() - (SAMPLE_POSTS.length - i) * 1800 * 1000),
      });
      createdPosts.push(post);
    }

    for (let i = 0; i < createdPosts.length; i++) {
      const post = createdPosts[i];
      let reactionCount = 0;
      for (let uIdx = 0; uIdx < 4; uIdx++) {
        const reactor = users[(i + uIdx) % users.length];
        const type = REACTION_POOL[(i + uIdx) % REACTION_POOL.length];
        await Reaction.findOneAndUpdate(
          { post: post._id, user: reactor._id },
          { post: post._id, user: reactor._id, type },
          { upsert: true }
        );
        reactionCount += 1;
      }

      let commentCount = 0;
      for (let c = 0; c < 2; c++) {
        const commenter = users[(i + c + 2) % users.length];
        await Comment.create({
          post: post._id,
          author: commenter._id,
          content: SAMPLE_COMMENTS[(i + c) % SAMPLE_COMMENTS.length],
        });
        commentCount += 1;
      }

      post.reactionsCount = reactionCount;
      post.commentsCount = commentCount;
      await post.save();
    }
    console.log(`✅ Seeded ${createdPosts.length} rich posts (with polls, hashtags, reactions & comments)`);
  }

  // Ensure nature video posts for Pulse Videos & Feed
  let addedNatureVideos = 0;
  for (let i = 0; i < NATURE_VIDEO_POSTS.length; i++) {
    const nv = NATURE_VIDEO_POSTS[i];
    const exists = await Post.exists({ videoUrl: nv.videoUrl });
    if (exists) continue;

    const hashtags = Array.from(
      new Set((nv.content.match(/#([a-zA-Z0-9_]+)/g) ?? []).map((t) => t.slice(1).toLowerCase()))
    );

    const videoPost = await Post.create({
      author: users[nv.authorIdx]._id,
      postType: 'video',
      content: nv.content,
      videoUrl: nv.videoUrl,
      hashtags,
      locationTag: nv.locationTag,
      visibility: 'public',
      status: 'published',
      viewsCount: 450 + i * 115,
      createdAt: new Date(Date.now() - (NATURE_VIDEO_POSTS.length - i) * 900 * 1000),
    });

    let reactionCount = 0;
    for (let uIdx = 0; uIdx < 5; uIdx++) {
      const reactor = users[(i + uIdx) % users.length];
      const type = REACTION_POOL[(i + uIdx) % REACTION_POOL.length];
      await Reaction.findOneAndUpdate(
        { post: videoPost._id, user: reactor._id },
        { post: videoPost._id, user: reactor._id, type },
        { upsert: true }
      );
      reactionCount += 1;
    }

    const commenter = users[(i + 1) % users.length];
    await Comment.create({
      post: videoPost._id,
      author: commenter._id,
      content: 'منظر طبيعي مذهل يبعث على الراحة! 🌿✨',
    });

    videoPost.reactionsCount = reactionCount;
    videoPost.commentsCount = 1;
    await videoPost.save();
    addedNatureVideos += 1;
  }
  if (addedNatureVideos > 0) {
    console.log(`✅ Seeded ${addedNatureVideos} live nature video posts`);
  }

  // Ensure active 24h Stories
  const activeStories = await Story.countDocuments({ expiresAt: { $gt: new Date() } });
  if (activeStories === 0) {
    const storyData = [
      {
        author: users[0]._id,
        content: 'Designing the new PulseSocial editorial feed today ✨',
        backgroundColor: '#4f46e5',
      },
      {
        author: users[1]._id,
        content: 'TypeScript 5.8 + Zod = Zero runtime surprises 🚀',
        backgroundColor: '#059669',
      },
      {
        author: users[2]._id,
        content: 'Shipping real-time WebSockets & Stories! 💬',
        backgroundColor: '#e11d48',
      },
      {
        author: users[4]._id,
        content: 'Building deterministic ranking in Pulse Intelligence 🧠',
        backgroundColor: '#d97706',
      },
      {
        author: users[7]._id,
        content: 'Join our upcoming Live Design Critique event! 🎨',
        backgroundColor: '#7c3aed',
      },
    ];

    for (const st of storyData) {
      await Story.create({
        author: st.author,
        type: 'text',
        content: st.content,
        backgroundColor: st.backgroundColor,
        visibility: 'public',
        viewers: [users[0]._id, users[1]._id],
      });
    }
    console.log(`✅ Seeded ${storyData.length} active 24h stories`);
  }

  // Ensure Events
  const existingEvents = await Event.countDocuments();
  if (existingEvents === 0) {
    const eventsData = [
      {
        title: 'TypeScript & Node.js Architecture Live Q&A',
        description: 'Deep dive into modular monoliths, Zod validation, and MongoDB scaling.',
        organizer: users[1]._id,
        startAt: new Date(Date.now() + 2 * 24 * 3600 * 1000),
        location: 'Online',
        isOnline: true,
        isLiveStream: true,
        attendees: [users[0]._id, users[1]._id, users[2]._id, users[4]._id],
      },
      {
        title: 'Editorial Social UI/UX Design Critique',
        description: 'Reviewing typography, spacing, and dark/light theme tokens live.',
        organizer: users[0]._id,
        startAt: new Date(Date.now() + 5 * 24 * 3600 * 1000),
        location: 'Online',
        isOnline: true,
        isLiveStream: true,
        attendees: [users[0]._id, users[2]._id, users[7]._id],
      },
      {
        title: 'Cairo Builders & Creators Meetup',
        description: 'In-person networking for developers, designers, and founders.',
        organizer: users[4]._id,
        startAt: new Date(Date.now() + 9 * 24 * 3600 * 1000),
        location: 'Cairo, Egypt',
        isOnline: false,
        isLiveStream: false,
        attendees: [users[0]._id, users[4]._id, users[1]._id],
      },
    ];

    for (const ev of eventsData) {
      await Event.create(ev);
    }
    console.log(`✅ Seeded ${eventsData.length} community events`);
  }

  // Ensure Groups & DMs + Notifications + Bookmarks for any real user in DB
  const existingGroups = await Conversation.countDocuments({ type: 'group' });
  if (existingGroups === 0) {
    const groupsData = [
      {
        name: 'TypeScript & Node.js Devs',
        description: 'Discuss TS patterns, Express architecture, Zod, and backend scaling.',
        creator: users[1]._id,
        members: [users[0]._id, users[1]._id, users[2]._id, users[6]._id],
        messages: [
          { sender: users[1]._id, content: 'Welcome to the TypeScript & Node.js group! 👋' },
          { sender: users[2]._id, content: 'Glad to be here! Loving the strict TS setup.' },
        ],
      },
      {
        name: 'UI/UX & Design Systems',
        description: 'Share dark/light mode inspiration, Tailwind tips, and component critiques.',
        creator: users[0]._id,
        members: [users[0]._id, users[2]._id, users[7]._id],
        messages: [
          { sender: users[0]._id, content: 'Drop your favorite editorial UI tips here!' },
          { sender: users[7]._id, content: 'Clean hairline dividers + strong typography never fail.' },
        ],
      },
      {
        name: 'General Hangout Lounge',
        description: 'Public community room for everyone on PulseSocial.',
        creator: users[7]._id,
        members: users.slice(0, 6).map((u) => u._id),
        messages: [
          { sender: users[7]._id, content: 'Hey everyone! How is your week going?' },
          { sender: users[4]._id, content: 'Shipping new features and drinking way too much coffee ☕' },
        ],
      },
    ];

    for (const g of groupsData) {
      const conv = await Conversation.create({
        type: 'group',
        name: g.name,
        description: g.description,
        isPublicGroup: true,
        participants: g.members,
        admins: [g.creator],
        createdBy: g.creator,
      });

      let lastMsgId;
      for (const m of g.messages) {
        const msg = await Message.create({
          conversation: conv._id,
          sender: m.sender,
          content: m.content,
          readBy: [m.sender],
        });
        lastMsgId = msg._id;
      }

      if (lastMsgId) {
        conv.lastMessage = lastMsgId;
        conv.lastMessageAt = new Date();
        await conv.save();
      }
    }
    console.log('✅ Seeded public communities');
  }

  // Populate demo Notifications, Bookmarks, and a Welcome Follow Request for any real logged-in user
  const realUsers = await User.find({ email: { $nin: SAMPLE_USERS.map((u) => u.email) } });
  const latestPost = await Post.findOne({ status: 'published' }).sort({ createdAt: -1 });

  for (const realUser of realUsers) {
    const notifCount = await Notification.countDocuments({ recipient: realUser._id });
    if (notifCount === 0) {
      await Notification.create([
        {
          recipient: realUser._id,
          actor: users[0]._id,
          type: 'follow',
          title: 'New follower',
          body: `${users[0].fullName} started following you`,
          link: `/u/${users[0].username}`,
          isRead: false,
        },
        {
          recipient: realUser._id,
          actor: users[1]._id,
          type: 'reaction',
          title: 'Welcome to PulseSocial',
          body: `${users[1].fullName} invited you to explore TypeScript & Node.js Devs`,
          link: '/explore',
          isRead: false,
        },
        {
          recipient: realUser._id,
          actor: users[2]._id,
          type: 'comment',
          title: 'Community highlight',
          body: `${users[2].fullName} posted a new poll in the feed`,
          link: '/',
          isRead: true,
        },
      ]);
    }

    if (latestPost) {
      await Bookmark.findOneAndUpdate(
        { user: realUser._id, post: latestPost._id },
        { user: realUser._id, post: latestPost._id, collectionName: 'Inspiration' },
        { upsert: true }
      );
    }

    const dmExists = await Conversation.exists({
      type: 'direct',
      participants: { $all: [users[0]._id, realUser._id] },
    });
    if (!dmExists) {
      const dm = await Conversation.create({
        type: 'direct',
        isPublicGroup: false,
        participants: [users[0]._id, realUser._id],
        createdBy: users[0]._id,
      });
      const msg = await Message.create({
        conversation: dm._id,
        sender: users[0]._id,
        content: `Hey ${realUser.fullName.split(' ')[0]}! Welcome to the new PulseSocial 👋`,
        readBy: [users[0]._id],
      });
      dm.lastMessage = msg._id;
      dm.lastMessageAt = new Date();
      await dm.save();
    }
  }

  await disconnectDB();
  console.log('🎉 Full PulseSocial demo database is ready!');
}

seed().catch((err) => {
  console.error('❌ Seed failed:', err);
  process.exit(1);
});

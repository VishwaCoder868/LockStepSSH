// Real `ps` output from the test servers in the test-servers folder, recorded on 2026-12-22.
// Columns: pid, parent, group, front group, terminal, user, name

export interface Recording {
  name: string
  loginShellPid: number
  /** Who the detector must report. null means: no shell is in front, so no news. */
  user: string | null
  method: 'su' | 'sudo' | null
  ps: string
}

export const recordings: Recording[] = [
  {
    name: 'idle (sudo-rs, Ubuntu 26.04)',
    loginShellPid: 829,
    user: 'nopass',
    method: null,
    ps: `7 1 7 -1 ? root sshd
815 7 815 -1 ? root sshd-session
828 815 815 -1 ? nopass sshd-session
829 828 829 829 pts/0 nopass bash
833 0 833 -1 ? nopass sh`
  },
  {
    name: 'sudo -i (sudo-rs, Ubuntu 26.04)',
    loginShellPid: 854,
    user: 'root',
    method: 'sudo',
    ps: `7 1 7 -1 ? root sshd
840 7 840 -1 ? root sshd-session
853 840 840 -1 ? nopass sshd-session
854 853 854 858 pts/0 nopass bash
858 854 858 858 pts/0 root sudo
860 858 860 861 pts/1 root sudo
861 860 861 861 pts/1 root bash
867 0 867 -1 ? nopass sh`
  },
  {
    name: 'sudo su - (sudo-rs, Ubuntu 26.04)',
    loginShellPid: 888,
    user: 'root',
    method: 'sudo',
    ps: `7 1 7 -1 ? root sshd
874 7 874 -1 ? root sshd-session
887 874 874 -1 ? nopass sshd-session
888 887 888 892 pts/0 nopass bash
892 888 892 892 pts/0 root sudo
894 892 894 897 pts/1 root sudo
895 894 895 897 pts/1 root su
897 895 897 897 pts/1 root bash
903 0 903 -1 ? nopass sh`
  },
  {
    name: 'su - developer (sudo-rs, Ubuntu 26.04)',
    loginShellPid: 925,
    user: 'developer',
    method: 'su',
    ps: `7 1 7 -1 ? root sshd
892 1 892 -1 ? root sudo
894 892 894 897 pts/1 root sudo
895 894 895 897 pts/1 root su
897 895 897 897 pts/1 root bash
911 7 911 -1 ? root sshd-session
924 911 911 -1 ? normal sshd-session
925 924 925 933 pts/2 normal bash
929 925 929 933 pts/2 root su
933 929 933 933 pts/2 developer bash
937 0 937 -1 ? normal sh`
  },
  {
    name: 'sudo asks for password (sudo-rs, Ubuntu 26.04)',
    loginShellPid: 959,
    user: null,
    method: null,
    ps: `7 1 7 -1 ? root sshd
892 1 892 -1 ? root sudo
894 892 894 897 pts/1 root sudo
895 894 895 897 pts/1 root su
897 895 897 897 pts/1 root bash
945 7 945 -1 ? root sshd-session
958 945 945 -1 ? sudoer sshd-session
959 958 959 963 pts/2 sudoer bash
963 959 963 963 pts/2 root sudo
964 0 964 -1 ? sudoer sh`
  },
  {
    name: 'sudo sleep (sudo-rs, Ubuntu 26.04)',
    loginShellPid: 985,
    user: null,
    method: null,
    ps: `7 1 7 -1 ? root sshd
892 1 892 -1 ? root sudo
894 892 894 897 pts/1 root sudo
895 894 895 897 pts/1 root su
897 895 897 897 pts/1 root bash
971 7 971 -1 ? root sshd-session
984 971 971 -1 ? nopass sshd-session
985 984 985 989 pts/2 nopass bash
989 985 989 989 pts/2 root sudo
991 989 991 992 pts/3 root sudo
992 991 992 992 pts/3 root sleep
993 0 993 -1 ? nopass sh`
  },
  {
    name: 'idle (classic sudo, Ubuntu 24.04)',
    loginShellPid: 563,
    user: 'nopass',
    method: null,
    ps: `7 1 7 -1 ? root sshd
551 7 551 -1 ? root sshd
562 551 551 -1 ? nopass sshd
563 562 563 563 pts/0 nopass bash
567 0 567 -1 ? nopass sh`
  },
  {
    name: 'sudo -i (classic sudo, Ubuntu 24.04)',
    loginShellPid: 586,
    user: 'root',
    method: 'sudo',
    ps: `7 1 7 -1 ? root sshd
574 7 574 -1 ? root sshd
585 574 574 -1 ? nopass sshd
586 585 586 590 pts/0 nopass bash
590 586 590 590 pts/0 root sudo
591 590 591 592 pts/1 root sudo
592 591 592 592 pts/1 root bash
597 0 597 -1 ? nopass sh`
  },
  {
    name: 'sudo su - (classic sudo, Ubuntu 24.04)',
    loginShellPid: 616,
    user: 'root',
    method: 'sudo',
    ps: `7 1 7 -1 ? root sshd
604 7 604 -1 ? root sshd
615 604 604 -1 ? nopass sshd
616 615 616 620 pts/0 nopass bash
620 616 620 620 pts/0 root sudo
621 620 621 623 pts/1 root sudo
622 621 622 623 pts/1 root su
623 622 623 623 pts/1 root bash
628 0 628 -1 ? nopass sh`
  },
  {
    name: 'su - developer (classic sudo, Ubuntu 24.04)',
    loginShellPid: 647,
    user: 'developer',
    method: 'su',
    ps: `7 1 7 -1 ? root sshd
635 7 635 -1 ? root sshd
646 635 635 -1 ? normal sshd
647 646 647 652 pts/0 normal bash
651 647 651 652 pts/0 root su
652 651 652 652 pts/0 developer bash
656 0 656 -1 ? normal sh`
  },
  {
    name: 'sudo asks for password (classic sudo, Ubuntu 24.04)',
    loginShellPid: 676,
    user: null,
    method: null,
    ps: `7 1 7 -1 ? root sshd
664 7 664 -1 ? root sshd
675 664 664 -1 ? sudoer sshd
676 675 676 679 pts/0 sudoer bash
679 676 679 679 pts/0 root sudo
680 0 680 -1 ? sudoer sh`
  },
  {
    name: 'sudo sleep (classic sudo, Ubuntu 24.04)',
    loginShellPid: 698,
    user: null,
    method: null,
    ps: `7 1 7 -1 ? root sshd
686 7 686 -1 ? root sshd
697 686 686 -1 ? nopass sshd
698 697 698 702 pts/0 nopass bash
702 698 702 702 pts/0 root sudo
703 702 703 704 pts/1 root sudo
704 703 704 704 pts/1 root sleep
705 0 705 -1 ? nopass sh`
  }
]

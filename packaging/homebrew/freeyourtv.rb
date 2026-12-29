class Freeyourtv < Formula
  desc "Interactive TV installer for Android TV, Google TV, and Fire TV (no AI required)"
  homepage "https://github.com/Bwillou1/free-your-tv"
  url "https://github.com/Bwillou1/free-your-tv/archive/refs/tags/v1.0.1.tar.gz"
  license "MIT"

  depends_on "go" => :build

  def install
    cd "cli" do
      system "go", "build", *std_go_args(ldflags: "-s -w -X main.version=#{version}"), "."
    end
  end

  test do
    assert_match "freeyourtv", shell_output("#{bin}/freeyourtv --version")
  end
end

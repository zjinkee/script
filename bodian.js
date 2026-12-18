var url = $request.url;
var body = $response.body;

if (/^https:\/\/bd-api\.kuwo\.cn\/api\/play\/music\/v2\/checkRight/i.test(url)) {
    var obj = JSON.parse(body);
    var data = {
        code: 200,
        msg: "success",
        reqId: obj.reqId,
        data: {
            status: 4
        },
        profileId: "site",
        curTime: Date.now()
    };
    $done({ body: JSON.stringify(data) });

} else if (/^https:\/\/bd-api\.kuwo\.cn\/api\/play\/music\/v2\/audioUrl/i.test(url)) {
    var obj = JSON.parse(body);
    var MusicID = (url.match(/[?&]musicId=([^&]+)/i) || [])[1];
    function Audio(opt) {
        opt = opt || {
            url: "https://mobi.kuwo.cn/mobi.s?f=web&source=kwplayer_ar_5.1.0.0_B_jiakong_vh.apk&type=convert_url_with_sign&format=flac&user=" + Math.floor(Math.random() * 90000000 + 10000000) + "&rid=" + MusicID,
            headers: {
                "User-Agent": "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36"
            }
        };
        $httpClient.get(opt, function(error, response, data) {
            if (error || !data) {
                return $done({ body });
            }
            var mobi = JSON.parse(data);
            if (mobi.code !== 200 || (mobi.data && mobi.data.ekey)) {
                if (mobi.code !== 200) {
                    console.log("波点音乐\n请求返还状态:" + mobi.code + "降级为MP3格式播放");
                } else {
                    console.log("波点音乐\nFLAC音源请求存在加密字段降级为MP3格式播放");
                }
                opt.url = opt.url.replace("format=flac", "format=mp3");
                return Audio(opt);
            }
            var data = {
                code: 200,
                msg: "success",
                reqId: obj.reqId,
                data: {
                    audioUrl: mobi.data.url,
                    format: mobi.data.format,
                    duration: mobi.data.duration,
                    bitrate: mobi.data.bitrate,
                    respCode: mobi.code,
                    p2pAudioSourceId: mobi.data.p2p_audiosourceid,
                    audioHttpsUrl: mobi.data.url
                },
                profileId: "site",
                curTime: Date.now()
            };
            $done({ body: JSON.stringify(data) });
        });
    }
    Audio();
   
} else if (/^https:\/\/bd-api\.kuwo\.cn\/api\/(ucenter\/users\/pub|ucenter\/users\/login)/i.test(url)) {
    var obj = JSON.parse(body);
    if (obj.data) {
        if (obj.data.userInfo) {
            var userInfo = obj.data.userInfo;
            userInfo.authType = 7;
            userInfo.isVip = 1;
            userInfo.vipType = 1;
            userInfo.payVipType = 1;
        }
        if (obj.data.payInfo) {
            var payInfo = obj.data.payInfo;
            payInfo.isVip = 1;
            payInfo.isVipBoolean = true;
            payInfo.signType = 1;
            payInfo.vipType = 1;
            payInfo.isPayVipBoolean = true;
            payInfo.isBigVipBoolean = true;
            payInfo.isBigPayVipBoolean = true;
            payInfo.isCtVipBoolean = true;
            payInfo.payVipType = 1;
            payInfo.actVipType = 1;
            payInfo.expireDate = 2555856000000;
            payInfo.payExpireDate = 2555856000000;
            payInfo.bigExpireDate = 2555856000000;
            payInfo.bigPayExpireDate = 2555856000000;
            payInfo.ctExpireDate = 2555856000000;
            payInfo.ctPayExpireDate = 2555856000000;
            payInfo.actExpireDate = 2555856000000;
            payInfo.signedCount = 2;
            payInfo.lastPayment = 3;
        }
    }
    $done({ body: JSON.stringify(obj) });

} else {
    $done({ body });
}

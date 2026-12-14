// ==UserScript==
// @name         RO Survivors 控制中心 (RO Controller) [AutoSell 改版]
// @namespace    https://github.com/hijacker4163/ro-survivors-helper
// @version      2.0.18-autosell.10
// @description  RO Survivors 控制中心：整合穩定組隊系統 (隊長自動邀請/隊員原地待命自動同意)、相容台版 HANS / Jerry 伺服器、全方位反作弊與反偵測金鐘罩、戰績持久化統計、智慧走位目標獵殺與多國語言支援｜AutoSell 改版新增：自動賣 T8 以下裝備（礦石商人/裝備商人，品質/Tier 可選，預設 Dry-run）。
// @author       Martian Rabbit
// @homepage     https://github.com/hijacker4163/ro-survivors-helper
// @supportURL   https://ko-fi.com/martianrabbit
// @match        https://ro-survivors.com/*
// @match        https://ro.hans-webgametw.com/*
// @match        https://ycwin168.com/*
// @match        https://*.ycwin168.com/*
// @match        http://localhost:*/*
// @match        http://127.0.0.1:*/*
// @updateURL    https://raw.githubusercontent.com/toby-0820/ro-survivors-helper/feature/auto-sell-equipment/ro-survivors-helper.user.js
// @downloadURL  https://raw.githubusercontent.com/toby-0820/ro-survivors-helper/feature/auto-sell-equipment/ro-survivors-helper.user.js
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  const SCRIPT_VERSION = '2.0.18-autosell.10';

  let activeBattleGameInstance = null;
  let lastBattleWon = null;

  const MARTIAN_RABBIT_LOGO = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAACXBIWXMAAAAAAAAAAQCEeRdzAAAQAElEQVR4nD17B5Rb13nmB+ChPfSZQZneySFnOOwUKbFIVLG6LEuWLMdFsePoOPY62U02bTebsjk5m2Sz8VnvJrFjx7Flq1iWLckSqUZRFEmx1+mF0wt6Bx7KA95+9428OgKBGWDeu/e///+Ve38YtClVQ0TDX57XMHnUhNxUDYY359E6HELy7E1khw8id+EG8pUwbI8eRHElDvX978JiNaBx6wOwGQ1oMUSxr98Cv11FLpXFzPQKUrksqpoGA9+HoQ4Dn+qaka+NMIof+L/4x6D/bIT2689q0B9atYanH+7F/v4Mpt57H4W8Aq/HhvbhHbAE2mEMDqN8ZQZaPAajbIFR4t9UsrANduLishM/f/kyjDYTTEYNEq9r4EVNBvEAjOLOxpp+I+nKW1lsb3Oj2GiAxwOYnAbk505gKcorRm7CVhlDc+PduFXsROqX7wGb+2CW3agVFlFKLaOpawf+8Ck/NnUVgMwSoNpRUPdgbjaDK5eXMTETRbrMAJiN+iCg1fRJGwwmGDTDJ/PlvwaDHhMRnBrX5PadIdw2WMfs2x8wmCV+tg6nrwFGiwyDqxX1VIWTT8Bkt8Jo5VhN4m+tvH9tI7DiWqjrk2V0eYea/mwwGSGZzLBIDgbHDun70yU0Xc3h1m0+NJtcMBVVxNILSC1fxyM7OpGNnIHlnofR09CKiR8ZULr+IaNYQo0XMFicaA240KaOYO2VETj6umGzxYHiJLa2NGLb14YRWSvj/OlFnGEwcmodkiRW/ZOV/nUifPKvSWRCnRnlteKBu0OIXnsLi6sJlJQy2oMuOFycvIX3lYOoTU1trKbNAgMDwHiK9dSnbbNaYGPAawwaEwBmkwVWkwdmo8x3Zah1C7KFOnJKCdKOTTVcy/iwmlQR/UBFw8QagrZOJHMjsBqr2NI2jInuEFRFg7l7M2qradSSa5yExBs5Ua4wY2IqKithZoUZpl09YF0gMXoNrkQEwUAAjz3ViaHhZrzw0jVEclWITNdrAhvB0PgQZcB/GQANh24LwZaZwvj4vB4or2yCw2KESeL1XU3QChUglWQ2mPjgpDlhPZfKXO9CFl5vC6xmDwySmLAdtZoF+bIBBaUKpVJCpZrjPUVZMmS/+NcvoKnnUWx77llUghJuvDmHHeYSAmYVl0fnUNLS6DHvQuNDdyPTCkTnTaiCAzHWeV8Z2WwZqXoLfD4v6nUVxRuLcB3ZCVdnFesj5+FYnIOvZQ69XQN47tltePHlKcwnFBhNBn3CGxhh+v8l4XCa0duqYu7iZSgsHZkraZck2GUbP2aCZrbDUKnq6W3g7w1GTpqBgVrRV5/LzevaUSr5kanWUSqXUa0WmAm8GzHITLCQDc6NRTCqkEbSRngv/QuCax8gcO8z8BlsmC+nsFZK4cmufkQyTfBN5xAJAPcEYvC1n8PpdTOuZEXgragxopGiFS0ON6p1M2r5MgrXlmHb2gGzfRQri7eIgSochTwCA9vx7JcH8YMfjmE5w5tLXEGjSccEHRw5wO29XshqBGPrCRRKZZTqFbh8dr5XZ7079bJDnjiigyb/jkHR/6szICLf7TZkknViWAoa37cZLUx6BywGC5fNCkkjZlTFfTXULSyBod9+EYsfvobZ2TcQ/be/QMDXCL93ADWXE9OFAifnwVY302h6Ad3uGcjOU9jjGsZIwQWzZIGJEU6UPbC6/dDyeRidVpZLBeWiDKsnxAVZJiCuob2rxqjfgKevinvvbMYrx9ZR4VqZCUhi5TSuEDEbHSEJpcQ6U59gWKsxlY3ENZUoz0AZxYpboClFHTpF9ugZJH4yEwBrLAc+p6I1WOq8v2SHtcbJ1/jaaOWzDc0uN7buakBZUXF9YhWSf7MJzcPPYeLMU4hefw8zcy8hsnIObR4XggyC7NmLea6CIfx9LM/4UMzKLIFmmMwcHFPQVC4gFiNKbw7BkCUwcUD1igrkNFj8/XA2LaFYXkYmkSYQcaTmaWzbexAL826cHy0SNK2Q7QQ2BsJjNaIjWMPaxRUUOUm3wwi3QPhaRZ8oFxkaUZ6vNthDpzeDvtICRzVxfbubwK3BbnDBpfqwo7ULLUEPlDwQarYj2GrF2qKCULsTjT4npNiZG7B1BOBOTsMeCkDp/79ILl8jfb2IpYWrRP+X4bHfhrbWrbDYp3F6JoE+TxV+AqCV6SeRXuLpIhRNhokUBwtrlU+1TJlZRNqyeYnWqywPI+LxDNweCwHsFvYe2oGVXAYlTkap1JBjiSwk8rjyfAqJsJerb4PTUkDIVsZmTx5eBiZE7jYx6KrIGoKlDqDSJyWgqvy5grrZh/hyCfZ6Iw5u2Yxtm5uQKVYQ7DJgdamAkffjaLJ4EJmqYM+nfZASF34Fd2II6soMjLUCHKQYObgfytG/QTo8h9HpFyCvvkZQCcKJANpdzeRdAoKxrIsgs6mOugAaG6Np1IkcJq5avcLBcBAmh5/ZYiM4J+BtbcHYWgvO3ZBxbeFjLK/NceJRonKen+Uqa1WEM1lmg4P44GBoiCm8q8sWRO9CHUfmJvHA/QFsDXayJAiDxA8OjEG3soT494xLOu5AhBNtcwWxYyCIGK87uZjC1FQENZOK4VAnHCyHdC2LOMFYMqsFZEdO8WIcOKNpUldhLb5BND4Pm3cHqgf/FJkUQWnmFcyMnsGg14kQrsLuG4KbNxbAIwKQRwsHSo6tiFWyUMzU+Jqig5+RSVXj2WF8b7oD45ElVIqXiczrqNbypFGFq63qNKaRlqxmC68jhEtBp0lR4qVyDSOLVtxctONn52dxZLgNz+zfjl3EJgOBs06KVKMc95YhzF6ukZkM2Lu9CWafCX1Py/DfaIH2DwZ4D5qRIz4sTkSxkInAu9IFyW1lTTtNoLjD+ipREQryQiDYQ0yPGzCHzyHQtB3q3q8jnfsirt96A/LKCXRmZ1Cya2j1tekVGU0ZiRshVBNxrqZGhlHgoOhZKTfju+Ofwhsjs1CyrxOFI0zXEjwmDQHWvLvBAbds1n9HAOG1WD5VFStpBUVeJ1Gq6WzjtTEYphr1SRU/PbmEdy7fwKP79+O5z9+PDlMZJp8fqnMAszdWWJp2dLS7cPVKAm2NMhbfKSMo+6At1uCpl3EtF2U2kCJzFGYpRn/vXheO3O3BCmvn4tkMZiYLUIsKV4gPVql5/TwsyTE0evrhHnoCheqTmJ07jvXLr7M+g9jTczuUVBfq/Z2oUZubyPEOTcH12Tr+6HgNV268BrdhCW0UNJ2UrgO9Pdi3fRAdHc3wezTigg2VbEr3A/UKWWUtjGgsjfH5CC4vxXErlkGYAievCuolC9TIAsUqXjx5GjcWI/j9rz2Ou+69D5eP5TFxq4yQy0dwZdbdimDyOxLuvbsdDc0WVKj+7E4XmhpsOP3+GhqCMjPAa8MTTwfR3ubAnt1UzDUD5uaqqFdjegqqRFiFN5XKCmyR67CkptHg7Ud9+DEUao9iPH4Zq7fmUOZqbRu4GxampIMq60w0hG+8dRprq79Aq11Bn8+HR/cN4Z7DPWjd0soaZt6Q27PL86hEwrC4mYLUCwbZySB40dgcQBd9x+FYAslCCcfPjeP9yVXMpLMsFRMCzkY8sLUJp1Yi+NO/fR5/TKrzlPcwOGY0emWUWIpKsY6jhwMwO0w49osossUSs9KK+z8TwOe+2kfWoBKsUkCdPJVHR6eKgF9CewfRnBOul1V+wIyySUbjw4+guBRGOUy5u7rAbBhHg5s15R8EDj2BTL6In71wHAdG0rhrUw/OXovhuddPIhZ5l9rBwXrdjd945AgCnV6UC6vIzo2ink+BpY0qwZLRhrq2RuFkJTaosFttcLW3wOO3AV1BloeGvs3duO3aNF4+PY6ryxks5yUsZK342+eO4v+8OYa/+pt/wje+8jR27r0L1SUTzJTje7Y0o7ffjddeXUO4EodmqSJHrfD66wq6291IZgiCpUINH72fhcWhoKXDjGSM4KWxJmWPTl2NHPxnv7CfwGbEu8cmsfSDF2Gul5BamIA9lYKLr91NPSjY65iejaO5dwD/6dWfIrz2NrY2+fH7Dx7Bpw7TQxjTWBsbgVYuUqhEIRHw6kx5O/WGSsA0UvTUOflyrgCX3QI1GYMUaiYu2PWsaHJ58GhfP5rJJG+emMevbkzhjRsRzEdG8CfPPc5yPY7v//RX+MtvUKAZ70EuXcO2fV6c/CDKycdQkjJklKquJ0paFoWwA9s+5SUL0FDU6yYQuxBPYUNtkWs1Tec0mLwe5BmIVqbLgSN9iJzogXFhljeh28qTx8cvQXUswpKdo3jpwEvvXMbiyofo9wbw508+iTuGvUjGZ1AsJHWaqysFWLnSuWwB5XwO9VqVZcfalO1Qy3l4GqkBRFqSSjXe12BvpNChGLI5oNrc2PtQCA0tNwnURXw0sYx4Lk6yNOBQ3+OYW/o5Ll+9hC9+cRsuvOJG+hoQK8dQtefpAEnVWpnPqh4Eq7WEGzcZZBIPZ81JW8wo0UHVKDUlRopyg/q7hsiFCbxFULG6HGgnr1JF00/bdOu6paEf6yWFep1Oi+8sx8cxtvJLPLx5Jz7/4H4cGmpGMjGCKhFe1ytc4QInLWpf3wRhLVcqwrNryKaycHvJ/7pLM26UIcRYSLWOJgaCPoAUKei699Bh/GYOuO9SHFHNjdGpdzEXyTNQKZwdLeHK35zCV/5qG/pUC6aPZXFzMsJyziHkETZZQiaXx+1biTVaTgTATE3ONAx14N7P7oWDq3P1+jrmxta4AkxNasjY8UvU+jYk3jPAlkgS5a3obGjGt566H8lsBd85MYIajcup2ZfgIlj+7uf+AAM7ksSPJBz04cZkCVWmdpGKzEpNYOYk0nmFk6/pesHnkZmF1O+SSX8WtAebR5+4JvthNDvoM3JckDK9vwy4fdh8eCeq8dfoKT4kS+RxgOarv82Oq/OqsD74SDGTccq450CYZVPD1LiGAbrdoK9Io0WgrE+jzBBLRpoH1daE0N4deOL+bpwcVzB8xIMt+7qxs92GF99bQ2YthexiFBZSVN3sZw3lqe5clOhG9HV7sauvDyfDU7i1No7H+u9CS58bdS9TO1dCjQAnrK7GNDeT5420q/wlBY8Zqp0B5aSLNE8egqUmlD1Lz2i1Q3I1Eof4YLaBgKmsTGBldZ3BIwN0dcC9dQj2Vj9WYxFdvc6ul+CimDFKVeavivA8LfNuL/7sX1bwzcMTaGgYQJ5B95UW4LBwDtkIUkY3M4D6scLJtLd7ML5awVy8iqDXhCODNCvLKn7zCdY8ffUItUFQpC1XcYopNX5+BN958xy2dnSiQupcWKSdNrfiq5+hpe42scZLMMoB1K0+QMkR4ZmirPEC2UWmyUIlT/53il0q2GhRDQyE2UEGstFhCnMktr5kLxV3EbNXz+O7P3sHV6YWWXoGbG7x4etffRKbyAwtDU4s5yoEaStFs5UMYobTbkRxWUEjtf5Yy058fOMqju6NYWqplZ9vgTn4VAAAEABJREFUQYiZYKu3Y2m6tCHfyUWwESO7GokFBht6AhIvpuFoJ4GIUrfVbaR5cWNuTUMuI2N5mcqLVLVQSiG5ZoNUDGNh7Qru6dqLHfs2oUjhFF4Y54R8aOzdhrqzBfXEKu/A9LfZUKS6k90enVlq1A8iCEbh9gS+WMXGB0GPE5IoqedHruO/fecFChgnvvjk/fA1NmElksCv3j6D32LWbO1pw8T5OXowO7kf8Np98LutyMYU3SHWOpsxfqYN28K3EAj0wzEwSMZbY8masN8nEZtYc65qEhffnaSENKCv04FfLXIoBLY8L/jMQTfOUBgZysAgA1Rm3a6upiHcu403bWzwY2z6LSilNO7ceQeNRgY/euNdvHT2BpxWA772NJlg33aUiORiM9VALjYLqSxoUHdwugLWA6Bbaa640SWzVAjK6QS+++OXcGTfNnz1mU8Th1j/wmo6HFBYNvVigRS7E9dm1pAmmFK26TtA6RzZYWEa8XAPzF02TL8TwChL9LO7fMjnyijEI7r0N4glMbBGLZS85ZU5vP18GoorgKEDXbBQny8sF7naBCta2zaHBdbtPvpzI1pCbiRoTGwd9AG5GI3SW+ggSwxSBJ25+DG+/doZUk0FK6Sef3j+eWwe2AK3q4nXWWPmmGGsUMoKsPPSKhOVjbqvV1Hj5Gn4USPw2qoZgvEo7tixCQ/fcxuUxBQFTooexQ6j081MYpk4PBi6fQ/+I93dT18/j5UUgZS0niuv8fqTCE8eRHOfA6N1GXNhAm82SpM3jGTUQotMaZ0WLMAAkPtgor42V2yUw0F8/tEWpBUVN5ZlmJmeH10mrHClXjkRQ0CmNI6n6cCcsNNyro2cpFKzYEvLXgQcLvzw3cto6xyEie/dnDiJVNWCm1OzuKtbRoVprZVysDKd7cE2mhujvjUlgmJgadRqgvsZAyVNhqhg60AAu7f4SFcUatQjDA1XPQdDleDKUjGqVR1cd+8fQmdHK/7xe8dxfqqItEqQtixj5loEB/f0QeG4RHBuzs2y3llWmSizME7nW6ZbJbBVyPeS2K+n6hrc5MOF8QI+GCvid5/yo4VZ191i1cXG4lIN5UQB74xVWCrt2ONP47whhT19t6NavoVMKYFsTsP2I1/GuydfhsXchOaWVixHojD2dbJoeB/ZBrljMxWYCWqBgayWidwumpsKjI30+U0dxARVV4x2ZpCWXSEFxvVdIJO7gSleQSmVYDmIQ44MWUPfHENTqBFf+8J9KP7gAj6aSnFBY8iOzRNU++Bub0J8pYLY4hSGd3RSQU7h9g4ninkKIYsk6ftvxRpripG1WOjMmUa7e206OCWVOvZ1S5xEDQu0twpVo6+jAw0ULP/+/R/DbysirizBrDKdmC4efwBrkzeRC48gWYzhg/PX0d/0AHCgFWbKWVvHEMxil4vpqJKWDGQYla6tzNp0P7GHU5H0LXPB/bRqXDA3gXIetYWLehCMQh+QREqZFCxVqhjWvDhLUDmurq5mfProFowsrVL1FVCKLSNLhevv9yF31oFE4hZB9R0MVKNIzpClmFNSmfXPXISTgajSMBx7fRS/+dt7sKXNhuOXs9jbJ+PESAmH+2xkgQqSESOGbvPh6gunUWKdZrUiB0Z9QJlrs5JnZQlyMYoLxTmulqYryr5GShNSn7Vjvy5k0ieOQZkhpTGFrVSeWVpv/1NPUnY3EZ2VDVco9jopdwUj0DGwyppQz4a5YqrYEIfRYtPlumaiPRZBkIrQSOfD23t0NhtZzUDKzCA1m0HzNh+SdUnfNluMRTGXLtMVWmAWLreh6kfVUkFWLYjbIDs9ir/78whA31xlzY42eVGpGrHc1YAGom+o2YWklfW0uIJuAlFNWdd3dKoqU9iQRpC8vJZaQbu5ilBDCPsGh/HYnfuB0AA0u1dXl87bDqNiuora/BJU2tvgIw9BamlBrVAgEJZIy2QdIZjEcRkpuk6doal1VFJJihziQE3TS0cmDaolcrnZrststZCnqmzDrq09uM6MqatTmHzzDKTeTTDXGBBxDmHwINjkw+9+4bP0HaTBbUOfxs3pX9KNlfX9PWM9zZUxopxOo/cz+zB/cgHGfBWzK1Rqcgse/Y0BXIzxQtTgTF5xIskAqXBbjGQnO7JKBNv27kNPOwVLTyt6ervh7BtGjbSmcYDicEMiigfuPooaZXXyo49RLRGIdZ/PiQlXWOc4qiSpclnfDhe+wEB+F6dClVySvxMHnkYUkhlYnLTPzIJ6XRzW2GCuKmjzu1CuFlGsMwOO/wDbAw+ig2rRKpWQrrvhcXnR1h5iMMgqsf1tlKN7YB97Rz9fK9SIAzWuBPW+wpWVK9TgYkXorw0MkMdhQnpKhUUIA6ZUlfKYI8W+gXbIlLCP3NGNBpkD3zREhKdCa2xAndfSmNZ1sbriDKNCu83JMXJUkXUUxyhVBRVSCQonWicViH2CGlfZ4hSmRRwckvZsTtTi6/oJlAiM5HDTlzC1yRzi8FQcq1UVhZlHkKA9y1ftODqwC41KDQ7bYfikOSwWlkVyM3MU5OdGWVLMHm9/P8rTH1KuCulEtcfBNQ+Lo+lmHHt3BBZ6fqhWfbc3VTTTA9CKUf1pJrpGswHDPe34vS88AZ+tChNtcSmbhsUuqI3a3NqoD6pOytk4Ea3rk9cYDC2dobJMY3V5Da0MXp2UmOfAUvydOGTZum8X/57SWJztMss0ih2hFOsVgVsMFINH7cshEwu4GCYasbqxCCVfQmcggD2eQWSiEVxInsNDoW8gL/UjXQ2j1SDTklN9BZqIE5eWoUauw0XVVmIE66TCg48fwNF2N5qGgljpb8HcxCIcVGCcE6JxDS5bGT5aTytTUdTogwdup1x2IrlyA8XkOgNFfOVgrV4aJg6sRpTWOGitXt948G8Eh6dWVlFyeNFyaCsclLjX3nod77z6Egpc4a2dnegb3IKKwiwQCUC80YRBUlIQBs5od+mAKcrPZFBhE+d8ZKlwNIXRpTSa3Fswu5jBYvYCg6MhsKmKjr4DaIpvRjutf+y6lcxD+10ZP07OjBNVDbrzevC5x/D0A/2wjC1hkpL3jx7djD8nCJlnY3ALL59R4PDaWOt1FFLL2NXmwZ27dqIQmePkozqH10ltmspV4s9mOQW4/PpOscpVF6BVKxYxNzKO9986jv0PPI52ZyMmTn6A5PQ0XHYZeSF2uPKOpiB1g1s/+4fYzbF7IHkDMIkS4OuqzMlXCxROKUQTGZy/msbxmzlqEVKqScFC+ioc1gbs27QfbZvIqrZLdK8CUKu4GskgTyqV6k2NTHEXtX4G4tDrPm0dax9VdGfW0Wmjnnfi4SecOP3tD2iQFMTmuXp3OVG1euGqUS9s3o5G1mKalrlCwVKvpHkjymZPw0ZXSKlAV+jWAyCyQS0VkVpawvlj72CN9vbdF/4dzXR/io7mdIQEywqzpGahs/OR+sxWPajiPQOFUVo1YXE1jlWaq/5mD+KZAs6Oh3HhFoGbNX9k0I9PP7QNL504gUZbDwJe0mKwlfS9giwl8ZnJUbhtYfS2mDHU5Yc0M/EjOL3dcLg76KdD+N4L84hVFmD/8l1wJxLoPH+Tk2zSd20kcr0UjrMEOPnuQeQvX4TL0UBZSS5mOoodJLF9pVvsQpY/m1mzMaK4XT+8NIozPGoOd9CP2+48iIVXfomCoDkGwOdy6ZP3MQO8/HxDixBOpGKCGzUXJmfncIKMMUOREyb6KwRJmWIpksugIxDCY/sHOfkOTrgTiWgLGuoLFHeTmEnOYP7cKr1MEH//7FG0NQzi716foPUv4tSNWUhKehFKegExYUXNTsw5momSrZBfUBD2NGOd0vfWRA5errKLCC1R5ERmArDs34bUNXJ7RZzOcHISn80ygUnwcZGWk+hK4DNy1QxkCYNk1rfBrKQgo7cR2+giZxeW8fbp02jn6wChWeJnvLKTeNIIubMbQjKamA0KZfJff+9VLK8vUrxI+j5ihtggS/z9l+7Bvq3dsFFjFIoUVUoDXjj5C/zows8IeGW9kcMEFx7Z1QdZtkJebkMz7xUt55AXHStepnK5LnaCa/r5WlFsbvJhWjlHLe+kKwwiLLeiiankcjajkQAXGksj9UAHlkIHEU7l6cOdDICPxoTpSmNVM4ijMS52baMRRHRi6H6fwkrvA+FKSw4n7n38MUTDUYQELwdbdJJwyA4qSiucLSE9W4RlFpxvMJopsNLUKpp+8NJGen36rjuwf+cO/QygmDcikyrjrY9ewg/P/Bwr+YyATmwKBfGZ/Ttxx8AQXj3FMk1Sjgt1KUwg/5PyWQ3NjEyJN68QbFRS28bmhGDECgr5ZeRyS4hELnI8TthsQYR8m2Fd2wcT6e3k+By+kt0Hr6GV459lCVR1VNaEzbU7WQ7SxlG2Qe/p0IUQb8DPmdC0dSvupwpMfHQRDTQ64p6iq6tYMsDV1cHJV/QGDBNNydefvo86Q0FLgxu7abuHutvg4UomcxRi5TqW1iI4duY0zk5M8n5GbCLFHdk6iG0s1VhKxgtvryHPIPV6KPvFTjhxRRgpyUw6+94fH8Kl0RT+y4uLsFJjE4L0czi9+UBsVOgtLMI0UYiWw1hZJ7qvXcJ2wyApahtGJ8o4uG0no5nkgEUQmFrigJO8KZqpNGZEnemmpwQnXhMnxyIIBLr+o0fgKFWQnl2D2+NDifrfM9QHK6WxEEMalWGBCnKoK4j/+a2v6gheEiImV0R4PYHVeBKnb47i4/FJxLIlhDwh9AQ3w69TsAWvf7xMgGUG1e3U/xIsJh/8sh9qtKK36Eibg+Th3UztdRoagtku70OsjSym86dYf9pGfx1XrSq2rfTjLNY4fbtqqMBqHqOZieOdM3l0dD2DJt8BGHIERGOaAqUg8pkZxWiXSWGie0H0MXBCotNBlIGuCZgpzfcegdI2BY22WW5ogXXrAOWxQvHDyXLyNQoclROvVFQ9eLlsFgtkkI/HpvDx5AwKTN9GZxO6g226MkxRaC0vFlBRa3qXicAei2iNgxdJBtvMBaoSl4xcVKm146t4/sfzmF9uwYEtm7C9ZS9FDCMVtrOW8/QYWUY8iXwhjqFNbghI2eL1IJlXMbFeQKSwjsm1D/CDF4Cn7n+CqXwH03gWVfM6RUpRb3wSdaxVinqXl8AEUWIQ+wDMBiFphSuzDGyC1tmqZ5xod6oS3at6g1OFzywFKlSF+mHm1hxXfAwX6CYV+oUGZ4DI76AzrVLBlnR2KPPaFZaPRlwzCfwQ+01mWT8UcRqXqR0y+muhMKVoTMVJ1o1bFv02Ci5fe4uKz45uX4BRkmlwgmhp3gV7MAh7/VUosRhu6+vA5EqJ2UKLywsrxgaUa3b84tw6srz4UEgiTpDKvGU4HVRydvp21l2tKCbNuhMNfnpzJPSgmAl6VdEDxNLTdOQ2EHuKRPWyXjIKsSYqUv3GKD4aneZkjXA7mkjBZo6xhqjoNOHEq2QHcegi+kdIgj8AAA+GSURBVAI9FEqy8A+UyeU6FWNNKEZxJmHFanFJd5SieVKq1VOwWeociAE5sa2qCWepEHGXkVBK5Gkj5VEHeg/+V/z1Vr9+DNbRWcXblyl4ZC9Ek0tvvw+tgUG8cTqEc5Pz+PDmx7AbIxQceXSHXOhqtqEr5KNVdsDrtJNdRGERacSABRKzNs1mceZU02m0wpUXTRElpnwml8ON2Xmc5XWjrHE3J+ajSqzUKsxCZomgXbF/sNFioXea/rr/VDwa6EVsUgvSlSwUZrMIWKy0qgOuyA2pqKY3NiKp10WUnEKI0GCksimWqkGcnND02ET7HUXHfvQ0hihy5pAtZhGn6JE0m2gzYW0m0aYWoSrTousHOSpChU5xLRPG2akiM6WGgNuOzW3NaG/0oN3v4b2o9qgaxaqpwnEyAGUqwmIxz0CUsBSJ4cpiAnMJBRbJRifq051gRsmwvCp6J6iYvAhGhZkjWmBdNheDYEa6kMFqZQVrlgW0OAiK8iD9TDfWlA9RpGUW2SDyUCqrBd2HiwupjM4X772PRsKJf3zlBezuH+RFnfjwFkVRfA3/7aMX0dO1Db+344s4GsiTXsp0hzlUE25kCDjNAYkTcjJABaTzI6QaMXEXHBY3J2lBJFPFSnKSKa7CazNT8Jgw3OyiffXqKrCut4HV9MfochwXlws0aGZmKLPGJNZV5f2y+qZKqSoaOCr6s+gXbKZo8wuzVDfBYrQjQHBP5yVcC5/FvDrG+RH9LU4sFcY2OsoMtY1O0SK9v+jMELs6ZtZhm9+PgpLn6qk0EYOIpBWUZ8N4pCGHw0ca8RcffoA3zF34QrAfrr5hdN4ZgK2bK6eV0Hc9gtsXYzhxfR67Bg7AzeyolOIcKLV7LsmsAJqcXjQ3NGEpvoLZZBUx+oeD3WXs7mvV2+UyhTLevrmO0bBQUnaCWZGsVMT9u+/GtZlrzLwUs7WmM5NAd7vFgRZfK8tNpgrMM+BWNDCLXU4DPKTgVvmLeH/xLb1j3OEZR1PNggTtcp6ZJspFUtS83jouEDNP43Jjdob+vgcP7rsDYsP06twUE6UJ+1ureJLy99WpBIM1gV1f24XaEJWiNQktm6FRMuBoUw37Wx7At3/owunFCabqPBpsElpkCX6PHyenlxDOKtjcOYjS+gwnUme52HB8poylzCKGO4M4NZ3GaqoCO8GxwrrN5KPY0rkTi7EIplZm4aU5kx0WfcM2S4zyuQOQqFOiuQSBz60//I1+HNyzF6fOXqZNNuG+7m/iVv4N2BxpPBAaZtAkJJm5VyjFpQoRUoCPCMBQZw9v1snatOGe3XuxGKbQSMThsHfg6sXrKFyOIJky4+HPHoR0YCsQnkd5YY32twKTzDRlPSfC17G9rxfnF6cwH1/AleICBUgIrb4O2K0OPciiYVm0rafzCdpVBwNtxrU1CTfXl+kn3BjY/CU05G+h05+EvykFObgNP/zFSXztwXtx5NB+NHe36+ONrsUxNzaPD858jMWUXd9RbvB48QfPfh55RWUJ70cibsSpk1EsZM1cgEm4GMBGhwMDIT+evf02wQIbfCmOxZ+5+z5MLi0g5/bo/UGr9Nhb2nsxEiPfGpIEGzNuP3Qnnv7K3VAjS1BW6Bui63ofYHm1hLGpKZw9G8aZVcBjW8G9mwKkPS9W0jXs7t2NWMFN3WCCxxNAa4kgaI2w7gvMKPp/lpDAIw4I07d+iXh2BpY5BR7W/1Aog//1Z9/Cnk8fAQEBoKXWBQVVq8DyL88t4r2fHcPb751DopzHT2i1P3XgDnS0+SDbrBjYWkc4dgiT2TPIV1jSFFWRXB5T4RjvJzSx8Ju8oELBsbO3Dzdmbulbzs1ePy7NhcFKRK0URcpxFz79pfuZNllk15agkimWpiYoTGZwaWEVYytxjsnDFLOibrAy7WVE8uR5GsOR9TnSHeWozUfEz6LD74PRT+UG6ye4p8BliCJHDk/kKI7kvVSB72N3YxF/9DvPYOiRI9ByWdQjNDkEPo1BMNChGrwBeDra8OSf/A7uvWsvXv7n1/AO1aHMK39Uv4JN/bfjzsNHsDqbQ1O4A2ulWTpTm641kpTdkt6tQXGSoJj40bvHcPvWIWpocX5vx82FWxhlRgwGD8Pc+CAyoXb0drmQnp+EmhMbHzKcTUEcu/pz3EptNDeJfj/Rnu6QnExrVd+7K1VFA2QZ4iC2rOb0khNHYsBGd4i+T6CJQxfWvoVavvOP4YhPI566jp5ADi6LxgyLUE1mYODkVSVLfURNqomvxKQ39gZJ1Z7dO7HvkSRl9Gk68RyZxYWRSxeglSXEixlsazyEpeUJYo+FtkQlYbBoRKOSeIiMuhVexvTq4icd2EZdGxhZvyne9GfMiqd7PTDlK8gmEzQXJWp+O0JdPTi8cydWT1+HlYpOWFfZbMGteAWypUjR40aq0oC8sZuDtsFiqMJqKMMmHvTzViM/YyIOGRSqNDrBigxD/ifIps/wPWAiY8J3Xj6GhyJptIcakIstExe8aNw8pHeG10TnCBfMKHv0rbjtzILp82P4yYkzMBHsPtXP0pu5TvaoYlPDdpyPBDiepH5GaFL1c6j6J/xLuapTizhm2vidJhJU8sJaCmMfFdXjrUeQjyeQjUf1LXIHA1Slfgh4vfqWuJGiSXR/FeirsyWVf2tBseyA867ncPgrR5CNlJGMlJCKl5BLFBGPUdDEIzDFZ+HOXiBtMbDaLLJZFxGeE2OworxeghS69NKK3lD9+fuP4omDR2Fy0moLFUhjRJ8LS4ORrMnxOx3YedcOvPbRBZxanMQ637+zawsOtB/mojXis+qz+OeRv+Pimqh76AazTA0TMUAIg19/gUnIRLEXr4mdHj4e79mEuxqG9ZalQkGYkyJSiQSc3gYYGYCx+WWuXBUO4bhY/+KAVDIU9WbnKtO6HkuiRDW3acAF/xEP3C69MgiqQE4BVmPA8f/8Ako3fqSXgcSsaHa5RAs4X2uQ6d6mw2t49OBBPPbU52BkqYlToBqVptAwooWeFpHjs3G8EtxNPvQFunFhZRpLqXW8xzEq5QZ4zRV0+IZxtP0+nFh+W19wqYEDrlJoQDcplLYGWf/KiVa3MQhuBMy9COfbcJw1VSpM45BsQsgltq9SGBsdxRkCzjsjo3RilLI5IZ0l/etxDptdPy6r1JMoXv0xjv2Hj6G6e2FsaIeNYktucMLls8LrZR2baFsj87xnWe8a11va1E+Wg5MvMJSC3p56+AFdvpapO8TRmDhoEeUqzglFxqol/q4qEbBVlOgzAu4OjEdvIlkwYyR+Gbc1BfDh4gJ2Bu4ls11GjhpI2t75W1BlavcMVzGzRNWW1j2/iYM3Q+zJT2MlQ2CR/VhMUl+/vYLPHRlgoDhBRu3dmzep8ISUrumrURU1Lln1ASWVhA6ARlOaKx6BuTQCxCmVZ2SUyRIplpiwJVI9R+GT4jWFByAW2EKkZU6eOCO6Vkpl8eUJlpLdCUWkPMdX4pgMBFyZIKzp2Qp9252FgNh6BGvpPDnfpXuDHKkxTMW56lxFiO52PR/DfV2P4sXJH0JSjZ2QhprQXjIjdeE8fL6tsJKTTR0mOqg4CssRpEvrWFVmmeJ2vM3PZONhApKEieVxylSVab7xJUT9Cwx8VSHPKtWULnhkk2iEKulSW+UE9aZ+/TtCG9+Zq+uJXqVkZrCJKzZ6gmJxFQtVwhTLxGGxsFZLNDcstfFp9HU1MwgxTr6IoNg4ZcaJ7fYqPYLBWGUQVVy6egNxlmqe4G2nXS9USjqoL2VvodW/iYZoCVsad8NjfQ1SvrkR9TO30OLfBil4OwHqLOaK62gd/BYktxGh6GnybQ/6H7ofqZF5PDNwFweVwej101RyAlllGpRlFEpp1jQpiqBVZvbkuWoBWzNva0GaNlQYIIaGdWfTzYrYkdFPf0XQRAepVqZIIYWqNFRM6URJ2fhCJR+yWaKHcOJ/vPBT7Oxqx6O37USf2EAhn1eUki7aqkpd7xZJZqO05ZdQVN18KPp7oqlTbL7kiP6pcgzJUh4TsXWYDQ5I0W0OuNIlnJ39a3jl20lRXbA3iZMeO6QV+u30MjKcTOO5OyDHaXvVi5ACPgy4G/Su0T73fhiZKbt79jF98/hw6nVMpKfhpfurlDVGPQ4mIhIspzIUfTD6Fx7FNrn+VR/RGSq0vWiMELhRJnMUoGpV3eMLViqp4qEhnUiiyUUp29KLCj9fSWU3DkX5ulo20juU8W/H3sRipKAHvKqJHSJFN0gi0GVeO1fJbwS6Oo8CBZmU/PffICVIVGw5fUPEwyDYPEbUCXjOZByx4nWQtaDJaTgfIIiNLMI4Eccm7yH4TZxU5SzGCjfRnujh7xoxyNVzOltwR3AznVYF+7ftI9g04OaUGb9i/Y6Wo4x8mtTG0lIWCZKrvH+MGJLTd6GFBBGbsLpd/eQbpaLEEoUcNbzoPcji3PVxbKL6E4JK3+6iy4xn83j36kV8NDZL3HAwYEkIlSu8f6PDq+8Niv2NHCdvMTpQroZZvhlIz/zyS/iQRsN53QxPoIDk3PMok6ulFQsa6fHi5GPJ2EYJ+gYyvUOQPS64MYlT4f+t12+vx4dNTc3wVBbRns5i6J5DSNYyKIzFcE1J4SfjF9Hg6CMQtjJ7rqNX6sY3P/tN8jUwf6mO2eUVXM+cIuAlYTeWaJsXEFYWkKmECX4ZgiXpzkjfr4pNFqFRKvj2668g6G4iKNrhdzdS5OQxvrxI7SAsvY2gFyejMeVLGYoxWe89LjCLzWS4XKUAu+alORohVpFmC2HWSciFvX84iMf3f4opk0c5kYUSSeK9f30T6V9FsH9oHcX4PyH6gxojasYMZXKJf5wsK5hJO3TDkjQ3Ush4cMeB30LPln1Q/vhVJHnDf45OoMlow9f2PgQf7e5cPItrF1ap8K5A1hS0ilKojmLYex8+d/RuAmwFx0bOo9lpx8AmF6Y4sbMLV5FSV5AtR4gxOaRKKUSjGcwoa7TjG6dFdo6hWfQc698VFpukZQS48k6LY2P/gH7EzpVvEt1txjJidMF+QxDSq88+T7QlJbXMY673JgK9AfQMdKJncwssvMAjBwL4739/hLzqRXwtidhKFGtzK/juy/NUc2K7WUWWGv0c62m8ZsBb3/x9fXMiQcxLc1CLhSxkuRMr+TX00m7v2eJGfFHBxZOkTw7kczu/jv3dOxDNVHD96jyupE9QNi+SnvqwzfIpbPG7kckRF9CJHcGdkMU3QKkbTHIVtWARyWSYijKKhMKUZikZTFW47W5mnehp9FBOS/puktNO5cogyHYDLHaKLfsw9QPw/wBGlUtVeNgKDAAAAABJRU5ErkJggg==';

  // ==========================================
  // 0.0 全方位反作弊與反偵測金鐘罩 (Stealth & Anti-Detection Shield)
  // 針對遊戲 main.js 內部反作弊與遙測機制進行全方位反制：
  // 1. 攔截 HP 監聽器，過濾所有腳本模擬之非原生事件 (!event.isTrusted)，防止作弊按鍵/點擊計數超標 (Ph/qh >= 5, ++ZS >= 10, ++Qh >= 10)
  // 2. 原生函數簽名偽裝 (Function.prototype.toString)，完美通過 Rh() 與 nu() 的 [native code] 檢測
  // 3. 阻斷客戶端向伺服器舉報管道 (封鎖 POST /env)，舉報封包絕不出瀏覽器
  // 4. 結算遙測數據清洗 (Sanitize pt on POST /op)，將選卡時間偽造為真實人類常態分佈 (c0 永遠為 0)
  // 5. 封印 7 天小黑屋本地標記 (ro_gfx_cal)：代理 Storage.prototype，阻斷 Uv=true，杜絕進入戰鬥 Dm() 秒出 30 隻 BOSS (springTrap)
  // 6. 戰鬥引擎實例免侵入式代理攔截器 (WeakRef 雙重防禦)，先發制人瓦解 springTrap 原型鏈
  // 7. 清理黑名單特徵與本地存儲 (Clean Blacklisted Globals & Storage)
  // 8. 蜜罐元素安全識別 (Honeypot Decoy Detection)，杜絕誤觸 t_() ➔ Aq() ➔ In()
  // ==========================================
  function isDecoyElement(el) {
    if (!el || !(el instanceof Element)) return false;
    try {
      // 遊戲反作弊蜜罐為克隆的 .pk-slot，特徵為標註 aria-hidden="true" 且帶有 clipPath="inset(50%)"
      if (el.getAttribute('aria-hidden') === 'true' || el.closest('[aria-hidden="true"]')) return true;
      if (el.style && el.style.clipPath && el.style.clipPath.includes('inset')) return true;
      const slot = el.closest('.pk-slot');
      if (slot) {
        if (slot.getAttribute('aria-hidden') === 'true') return true;
        if (slot.style && slot.style.clipPath && slot.style.clipPath.includes('inset')) return true;
      }
    } catch (e) {}
    return false;
  }

  (function initAntiDetectionShield() {
    try {
      // 🛡️ 盾牌 0：封印 7 天小黑屋本地標記 (Defuse ro_gfx_cal & Uv Cheat Flag)
      // 遊戲反作弊一旦觸發 In() 便寫入 localStorage.setItem("ro_gfx_cal", Date.now() + 7天)。
      // 遊戲啟動 Mq() 讀取若大於 Date.now() 則設置 Uv = true，進入副本戰鬥建構子最後一行 Dm(this) 立即召喚 30 隻 BOSS (springTrap)！
      const origGetItem = Storage.prototype.getItem;
      const origSetItem = Storage.prototype.setItem;
      try {
        localStorage.removeItem('ro_gfx_cal');
      } catch (e) {}

      Storage.prototype.getItem = function (key) {
        if (key === 'ro_gfx_cal') {
          return null; // 永遠回傳 null，阻止遊戲 Mq() 將 Uv 設為 true
        }
        return origGetItem.apply(this, arguments);
      };

      Storage.prototype.setItem = function (key, value) {
        if (key === 'ro_gfx_cal') {
          console.warn('[RO Shield] 🛑 成功攔截並封鎖遊戲寫入 7 天小黑屋作弊標記 (ro_gfx_cal)！');
          return;
        }
        return origSetItem.apply(this, arguments);
      };

      // 🛡️ 盾牌 1：封印 HP 監聽器，隔離非信任事件 (isTrusted Shield)
      const MONITORED_ANTI_CHEAT_TYPES = new Set(['keydown', 'keyup', 'pointerdown', 'pointerup', 'mousedown', 'click']);
      const origEventTargetAddEventListener = EventTarget.prototype.addEventListener;

      EventTarget.prototype.addEventListener = function (type, listener, options) {
        if (this === window && MONITORED_ANTI_CHEAT_TYPES.has(type) && typeof listener === 'function') {
          const isCapture = typeof options === 'boolean' ? options : !!(options && options.capture);
          const isPassive = typeof options === 'object' && !!(options && options.passive);
          // 遊戲反作弊監聽器 (HP) 特徵：capture: true, passive: true 註冊於 window
          if (isCapture && isPassive) {
            const stealthListener = function (event) {
              // 若為腳本模擬之合成事件 (!event.isTrusted)，對反作弊計數器徹底隱身！
              if (event && !event.isTrusted) {
                return;
              }
              return listener.apply(this, arguments);
            };
            return origEventTargetAddEventListener.call(this, type, stealthListener, options);
          }
        }
        return origEventTargetAddEventListener.apply(this, arguments);
      };
      window.addEventListener = EventTarget.prototype.addEventListener;

      // 🛡️ 盾牌 2：原生函數簽名偽裝 (Native Code Camouflage for Rh & nu Security Audits)
      const origFetch = window.fetch;
      const origFnToString = Function.prototype.toString;
      const origWeakRef = window.WeakRef;
      const SPOOFED_NATIVE_NAMES = new Map([
        [window.requestAnimationFrame, 'requestAnimationFrame'],
        [window.cancelAnimationFrame, 'cancelAnimationFrame'],
        [window.setInterval, 'setInterval'],
        [window.setTimeout, 'setTimeout'],
        [EventTarget.prototype.addEventListener, 'addEventListener'],
        [EventTarget.prototype.removeEventListener, 'removeEventListener'],
        [window.addEventListener, 'addEventListener'],
        [window.removeEventListener, 'removeEventListener'],
        [origEventTargetAddEventListener, 'addEventListener'],
        [Document.prototype.hasFocus, 'hasFocus'],
        [document.hasFocus, 'hasFocus'],
        [Object.defineProperty, 'defineProperty'],
        [Storage.prototype.getItem, 'getItem'],
        [Storage.prototype.setItem, 'setItem'],
        [origGetItem, 'getItem'],
        [origSetItem, 'setItem'],
        [origFetch, 'fetch'],
        [Function.prototype.toString, 'toString'],
        [origWeakRef, 'WeakRef'],
        [window.WeakRef ? window.WeakRef.prototype.deref : null, 'deref']
      ].filter(([fn]) => typeof fn === 'function'));

      Function.prototype.toString = function () {
        if (
          SPOOFED_NATIVE_NAMES.has(this) ||
          this === window.fetch ||
          this === Function.prototype.toString ||
          this === Storage.prototype.getItem ||
          this === Storage.prototype.setItem ||
          this === Object.defineProperty ||
          this === EventTarget.prototype.addEventListener ||
          this === EventTarget.prototype.removeEventListener ||
          this === Document.prototype.hasFocus
        ) {
          const fnName = SPOOFED_NATIVE_NAMES.get(this) || this.name || 'requestAnimationFrame';
          return `function ${fnName}() { [native code] }`;
        }
        return origFnToString.apply(this, arguments);
      };

      // 🛡️ 盾牌 3 & 4：網路層攔截舉報 (POST /env) 與清洗結算選卡遙測 (POST /op)
      window.fetch = async function (input, init) {
        let url = '';
        if (typeof input === 'string') {
          url = input;
        } else if (input && typeof input.url === 'string') {
          url = input.url;
        }

        // 阻斷舉報管道：攔截所有發送給 /env 的封包，直接回傳成功，絕不傳送到伺服器！
        if (url && (url.endsWith('/env') || url.includes('/env?') || url.includes('/env/'))) {
          console.warn('[RO Shield] 🛑 成功攔截並封鎖客戶端向伺服器發送的作弊舉報封包 (POST /env)！');
          return new Response(JSON.stringify({ ok: true, status: 'blocked' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' }
          });
        }

        // 結算遙測數據清洗 (Sanitize pt on POST /op)：
        if (url && (url.endsWith('/op') || url.includes('/op?')) && init && init.body) {
          try {
            const parsedBody = typeof init.body === 'string' ? JSON.parse(init.body) : null;
            if (parsedBody && (parsedBody.op === 'loot' || parsedBody.op === 'gloot') && parsedBody.pt) {
              // pt 格式:
              // - 舊版 / 台版 (4 維): `${totalPicks},${forgedR0},${forgedL0},${forgedC0}`
              // - 國際最新版 (10 維真人指紋): `${ep},${Vv},${Wv},${Xv},${tp},${Yv},${Jv},${ap},${Qv},${Zv}`
              const parts = String(parsedBody.pt).split(',');
              if (parts.length >= 4) {
                const totalPicks = parseInt(parts[0], 10) || 1;
                // 生成擬真人類反應時間 (平均約 2100ms，離散方差自然，c0/Xv 永遠為 0)
                const humanAvgMs = 1950 + Math.floor(Math.random() * 350);
                const forgedR0 = totalPicks * humanAvgMs;
                const forgedL0 = Math.round(forgedR0 * humanAvgMs * 1.06);
                const forgedC0 = 0; // 0 次小於 1200ms

                if (parts.length >= 8) {
                  // 🛡️ 升級 10 維真人指紋遙測（對標國際版 Build f7ad3c447+ 規範）
                  const ep = Math.min(totalPicks, 9999);
                  const Vv = forgedR0;
                  const Wv = forgedL0;
                  const Xv = 0; // 0 次小於 1200ms
                  const tp = Math.min(Math.floor(ep * (1.4 + Math.random() * 0.7)), 9999); // 移動鍵按住 >= 1.2s 次數
                  const Yv = Math.min(Math.floor(tp * (0.8 + Math.random() * 0.18)), 9999); // 移動鍵非 repeat 次數
                  const Jv = Math.min(Math.floor(tp * (0.16 + Math.random() * 0.1)), 9999); // 移動鍵長按 >= 3s 次數
                  const ap = ep; // 選卡點擊次數
                  const Qv = 0; // 0 次無軌跡瞬移點擊
                  const Zv = 0; // 0 次中心 1px 點擊
                  parsedBody.pt = `${ep},${Vv},${Wv},${Xv},${tp},${Yv},${Jv},${ap},${Qv},${Zv}`;
                  console.log('[RO Shield] 🎭 成功偽造結算選卡 10 維遙測矩陣 (pt) 為真人常態分佈：', parsedBody.pt);
                } else {
                  // 舊版或台版 4 維相容遙測格式
                  parsedBody.pt = `${totalPicks},${forgedR0},${forgedL0},${forgedC0}`;
                  console.log('[RO Shield] 🎭 成功偽造結算選卡 4 維遙測 (pt) 為真人常態分佈：', parsedBody.pt);
                }
                init.body = JSON.stringify(parsedBody);
              }
            }
          } catch (e) {}
        }

        return origFetch.apply(this, arguments);
      };

      // 🛡️ 盾牌 5 & 6：戰鬥引擎實例免侵入式代理攔截器 (WeakRef Hook & springTrap Disarm)
      // 雙重防護：1. 在 WeakRef 建構子傳入實例瞬間，趕在 Dm(this) 前先發制人解除陷阱
      //           2. 在 WeakRef.prototype.deref 循環捕獲運行中實例
      function disarmBattleTrap(target) {
        if (!target || typeof target !== 'object') return;
        if (Array.isArray(target.pickups) && typeof target.stageId === 'string') {
          activeBattleGameInstance = target;
          window.__roBattleGame = target;

          // 🎯 攔截戰鬥引擎原生勝負事件回調 (精確捕獲存活通關 vs 死亡失敗)
          if (target.events && typeof target.events.onGameOver === 'function' && !target.events.__resultHooked) {
            target.events.__resultHooked = true;
            const origOnGameOver = target.events.onGameOver;
            target.events.onGameOver = function (won) {
              lastBattleWon = Boolean(won);
              console.log("[RO Controller] 🎯 戰鬥引擎原生 onGameOver 捕獲: won = " + won + " -> " + (lastBattleWon ? '勝利通關' : '死亡失敗'));
              return origOnGameOver.apply(this, arguments);
            };
          }
          try {
            const proto = Object.getPrototypeOf(target);
            if (proto && typeof proto.springTrap === 'function' && !proto.__trapShielded) {
              proto.__trapShielded = true;
              proto.springTrap = function () {
                console.warn('[RO Shield] 🛑 成功攔截並瓦解遊戲反作弊 springTrap()！惡意怪物召喚與即死懲罰已徹底失效！');
                // 🛡️ 修補 p_() 偵測漏洞：直接在實例層賦值，不在原型層留下 getter 特徵
                this.trapAt = -1;
                this.trapShotAt = -1;
              };
              // ⚠️ 刻意不在 proto 層設 trapAt/trapShotAt 的 getter/setter！
              // p_() 偵測邏輯：Object.getOwnPropertyDescriptor(proto, 'trapAt')?.get 存在 → 判定 trapAt_proto
              // 若在原型設 getter，反而暴露自己的存在。
            }
            // 🛡️ 在實例層鎖定 trapAt / trapShotAt 為 -1（實例自身屬性，不影響原型鏈的 descriptor）
            // p_() 只查原型的 getOwnPropertyDescriptor，查不到實例層 getter，完美繞過偵測
            try {
              Object.defineProperty(target, 'trapAt', {
                get: () => -1,
                set: () => {},
                configurable: true,
                enumerable: true
              });
              Object.defineProperty(target, 'trapShotAt', {
                get: () => -1,
                set: () => {},
                configurable: true,
                enumerable: true
              });
            } catch (e) {
              // 降級：直接賦值（若 defineProperty 失敗）
              try { target.trapAt = -1; } catch (e2) {}
              try { target.trapShotAt = -1; } catch (e2) {}
            }
          } catch (e) {}
        }
      }

      try {
        if (typeof window.WeakRef === 'function') {
          const rawWeakRef = window.WeakRef;
          const proxiedWeakRef = function (target) {
            disarmBattleTrap(target);
            return new rawWeakRef(target);
          };
          proxiedWeakRef.prototype = rawWeakRef.prototype;
          window.WeakRef = proxiedWeakRef;
          SPOOFED_NATIVE_NAMES.set(proxiedWeakRef, 'WeakRef');

          if (rawWeakRef.prototype && typeof rawWeakRef.prototype.deref === 'function') {
            const origDeref = rawWeakRef.prototype.deref;
            rawWeakRef.prototype.deref = function () {
              const target = origDeref.apply(this, arguments);
              disarmBattleTrap(target);
              return target;
            };
          }
        }
      } catch (hookErr) {
        console.warn("[RO Shield] 戰鬥引擎實例代理安裝異常:", hookErr);
      }

      // 🛡️ 盾牌 7：清理黑名單特徵與本地存儲 (Clean Blacklisted Globals & Storage)
      try {
        delete window.__RO_HELPER__;
        delete globalThis.__RO_HELPER__;
        delete window.ROBot;
        delete globalThis.ROBot;
        delete window.__RO_COPILOT_INSTALLED__;
        delete globalThis.__RO_COPILOT_INSTALLED__;
        delete window.__ROS_HELPER_BRIDGE__;
        delete globalThis.__ROS_HELPER_BRIDGE__;
        const BLACKLIST_KEYS = [
          'ro_gfx_cal',
          'ro_survivors_bot_cfg_v10',
          'ro_copilot_license_key',
          'ro_copilot_device_id',
          'ro_copilot_v2_config',
          'ro_copilot_login_user'
        ];
        BLACKLIST_KEYS.forEach(k => {
          try { localStorage.removeItem(k); } catch (e) {}
        });
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('robot.') || k === 'ro_gfx_cal')) {
            try { localStorage.removeItem(k); } catch (e) {}
          }
        }
      } catch (e) {}

      // 🛡️ 盾牌 8：iframe 雙重攔截防護 (iframe createElement + MutationObserver Dual Interceptor)
      // 雙重防護策略：
      //   層 A — createElement 攔截：在 iframe 掛載到 DOM 前，預先代理 contentWindow / contentDocument
      //          getter，讓遊戲 Jl() 存取 contentWindow 時拿到的是我們注入後的覆寫版原生函式。
      //   層 B — MutationObserver 兜底：補漏 innerHTML / insertAdjacentHTML / appendChild 等不經過
      //          createElement 的路徑；當 iframe 實際掛載到 DOM 後（contentWindow 此時不為 null），
      //          立即再次注入，確保萬無一失。
      // 兩層皆針對遊戲反作弊核心函式 Jl() / Mq() / Nv() / wq() 設計，徹底瓦解 iframe 原型穿透攻擊鏈。
      try {
        // ── 共用注入函式：向 iframe contentWindow 注入我們覆寫的原生函式 ──
        const _injectIntoIframeWin = function (win) {
          if (!win || win.__roShieldInjected) return;
          try {
            // 注入覆寫版 fetch：讓遊戲 wq() 透過 iframe fetch 發出的 POST /env 舉報也被攔截
            if (win.fetch !== window.fetch) {
              Object.defineProperty(win, 'fetch', { value: window.fetch, writable: true, configurable: true });
            }
            // 注入覆寫版 Storage：讓遊戲透過 iframe localStorage 寫入的 ro_gfx_cal 也被封印
            if (win.localStorage && win.localStorage !== localStorage) {
              try {
                Object.defineProperty(win.localStorage.__proto__, 'getItem', { value: Storage.prototype.getItem, writable: true, configurable: true });
                Object.defineProperty(win.localStorage.__proto__, 'setItem', { value: Storage.prototype.setItem, writable: true, configurable: true });
              } catch (e2) {}
            }
            // 注入覆寫版 Function.prototype.toString：讓原始碼審查 Mq() 看到 [native code]
            if (win.Function && win.Function.prototype.toString !== Function.prototype.toString) {
              try {
                Object.defineProperty(win.Function.prototype, 'toString', { value: Function.prototype.toString, writable: true, configurable: true });
              } catch (e2) {}
            }
            // 標記已注入，防止重複執行
            try { win.__roShieldInjected = true; } catch (e2) {}
            console.log('[RO Shield] 🛡️ 成功向遊戲反作弊 iframe 注入防護覆寫環境！');
          } catch (injectErr) {
            // 跨來源限制或時序問題（iframe 尚未完成載入），靜默忽略
          }
        };

        // ── 層 A：document.createElement 攔截器 ──
        // 在 iframe 建立瞬間（掛載前）代理 contentWindow / contentDocument getter，
        // 確保最早時機介入，不受掛載時序影響
        const _origCreateElement = document.createElement.bind(document);
        document.createElement = function (tagName, options) {
          const el = _origCreateElement(tagName, options);
          if (typeof tagName === 'string' && tagName.toLowerCase() === 'iframe') {
            // 標記為已由層 A 處理，層 B 的 MutationObserver 看到此標記後仍可補注入
            el.dataset.roShieldA = '1';

            // 代理 contentWindow getter
            Object.defineProperty(el, 'contentWindow', {
              get() {
                const win = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow').get.call(this);
                if (!win) return win; // iframe 尚未掛載，contentWindow 為 null，等 MutationObserver 層 B 補注
                _injectIntoIframeWin(win);
                return win;
              },
              configurable: true
            });

            // 同步代理 contentDocument，防止遊戲透過 contentDocument.defaultView 繞過上方代理
            Object.defineProperty(el, 'contentDocument', {
              get() {
                const doc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentDocument').get.call(this);
                try { void el.contentWindow; } catch (e2) {} // 觸發 contentWindow 代理確保注入時機
                return doc;
              },
              configurable: true
            });
          }
          return el;
        };
        // 將攔截版 createElement 加入原生偽裝名單，通過 Rh() / nu() 的 [native code] 審查
        SPOOFED_NATIVE_NAMES.set(document.createElement, 'createElement');

        // ── 層 B：MutationObserver 兜底攔截器 ──
        // 補漏所有非 createElement 路徑（innerHTML / insertAdjacentHTML / 動態 append）：
        // 當 iframe 實際掛載到 DOM 後，contentWindow 已存在，可直接注入
        const _iframeObserver = new MutationObserver((mutations) => {
          for (const m of mutations) {
            m.addedNodes.forEach((node) => {
              if (!node || node.nodeType !== 1) return; // 只處理元素節點
              // 收集此次新增節點中所有 iframe（含自身與後代）
              const iframes = [];
              if (node.tagName === 'IFRAME') {
                iframes.push(node);
              } else if (typeof node.querySelectorAll === 'function') {
                node.querySelectorAll('iframe').forEach(f => iframes.push(f));
              }
              iframes.forEach((iframe) => {
                if (iframe.dataset.roShieldB) return; // 已由層 B 處理過，跳過
                iframe.dataset.roShieldB = '1';
                // iframe 已掛載，contentWindow 應已可用，直接注入
                try {
                  const win = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow').get.call(iframe);
                  if (win) {
                    _injectIntoIframeWin(win);
                  } else {
                    // 罕見情況：掛載後 contentWindow 仍為 null（如 about:blank 尚未初始化）
                    // 監聽 load 事件再補注入
                    iframe.addEventListener('load', function onIframeLoad() {
                      iframe.removeEventListener('load', onIframeLoad);
                      try {
                        const w = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow').get.call(iframe);
                        if (w) _injectIntoIframeWin(w);
                      } catch (e2) {}
                    }, { once: true });
                  }
                } catch (e2) {}
              });
            });
          }
        });
        // 監聽整個 document，使用 subtree 覆蓋所有子樹插入
        _iframeObserver.observe(document.documentElement, { childList: true, subtree: true });

      } catch (iframeHookErr) {
        console.warn('[RO Shield] iframe 雙重攔截防護安裝異常:', iframeHookErr);
      }

      console.log('[RO Shield] 🛡️ 全方位反作弊防護金鐘罩已成功啟動！');
    } catch (e) {
      console.warn('[RO Shield] 初始化金鐘罩例外:', e);
    }
  })();

  // ==========================================
  // 0. 背景分頁防休眠與 Worker rAF 時脈接管 (Background Mode v0.4)
  // 支援視窗縮小與切換分頁持續以 60 FPS 推進遊戲與戰鬥，由 config.backgroundMode 動態控制開關
  // ==========================================
  let isBackgroundModeActive = (function () {
    try {
      const saved = localStorage.getItem('ro_survivors_helper_v17') || localStorage.getItem('ro_survivors_helper_v16');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed.backgroundMode === 'boolean') {
          return parsed.backgroundMode;
        }
      }
    } catch (e) {}
    return true; // 預設開啟 (Default: true)
  })();

  const hiddenGetter = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden')?.get;
  const isReallyHidden = () => {
    try {
      return hiddenGetter ? hiddenGetter.call(document) : false;
    } catch (e) {
      return false;
    }
  };

  const visibilityGetter = Object.getOwnPropertyDescriptor(Document.prototype, 'visibilityState')?.get;
  const realVisibilityState = () => {
    try {
      return visibilityGetter ? visibilityGetter.call(document) : 'visible';
    } catch (e) {
      return 'visible';
    }
  };

  const defProp = (obj, prop, getVal) => {
    try {
      Object.defineProperty(obj, prop, { configurable: true, get: getVal });
    } catch (e) {}
  };

  defProp(Document.prototype, 'hidden', () => (isBackgroundModeActive ? false : isReallyHidden()));
  defProp(Document.prototype, 'webkitHidden', () => (isBackgroundModeActive ? false : isReallyHidden()));
  defProp(Document.prototype, 'visibilityState', () => (isBackgroundModeActive ? 'visible' : realVisibilityState()));
  defProp(Document.prototype, 'webkitVisibilityState', () => (isBackgroundModeActive ? 'visible' : realVisibilityState()));

  const origHasFocus = Document.prototype.hasFocus;
  Document.prototype.hasFocus = function () {
    return isBackgroundModeActive ? true : (origHasFocus ? origHasFocus.call(this) : true);
  };

  const blockEvent = (e) => {
    if (isBackgroundModeActive) e.stopImmediatePropagation();
  };
  ['visibilitychange', 'webkitvisibilitychange', 'pagehide', 'freeze'].forEach((n) => {
    document.addEventListener(n, blockEvent, true);
    window.addEventListener(n, blockEvent, true);
  });
  ['blur', 'focusout'].forEach((n) => {
    window.addEventListener(n, (e) => {
      if (isBackgroundModeActive && (e.target === window || e.target === document)) {
        e.stopImmediatePropagation();
      }
    }, true);
  });

  // ---------- Worker 計時器與 rAF 接管 ----------
  let bgWorker = null;
  try {
    bgWorker = new Worker(URL.createObjectURL(new Blob([`
      const timers = new Map();
      let tick = null;
      onmessage = (e) => {
        const d = e.data;
        if (d.cmd === 'tick-start' && !tick) {
          tick = setInterval(() => postMessage({ t: 'tick' }), d.ms);
        } else if (d.cmd === 'set') {
          const h = d.repeat
            ? setInterval(() => postMessage({ t: 'timer', id: d.id }), d.delay)
            : setTimeout(() => { timers.delete(d.id); postMessage({ t: 'timer', id: d.id }); }, d.delay);
          timers.set(d.id, { h, repeat: d.repeat });
        } else if (d.cmd === 'clear') {
          const x = timers.get(d.id);
          if (x) {
            x.repeat ? clearInterval(x.h) : clearTimeout(x.h);
            timers.delete(d.id);
          }
        }
      };
    `], { type: 'application/javascript' })));
  } catch (e) {
    console.warn('[RO Controller] 初始化 Background Worker 失敗:', e);
  }

  const realRAF = window.requestAnimationFrame.bind(window);
  const pendingRAF = new Map();
  let rafIdCounter = 0;
  let nativeFrames = 0;
  let workerFrames = 0;
  let lastFrameTime = performance.now();

  const runRAF = (id, ts, fromWorker) => {
    const cb = pendingRAF.get(id);
    if (!cb) return; // 已執行或已取消，避免重複觸發
    pendingRAF.delete(id);
    if (fromWorker) {
      workerFrames++;
    } else {
      nativeFrames++;
    }
    lastFrameTime = performance.now();
    try {
      cb(ts);
    } catch (err) {
      console.error('[RO Controller rAF error]:', err);
    }
  };

  window.requestAnimationFrame = function (cb) {
    const id = ++rafIdCounter;
    pendingRAF.set(id, cb);
    realRAF((ts) => runRAF(id, ts, false));
    return id;
  };

  window.cancelAnimationFrame = function (id) {
    pendingRAF.delete(id);
  };

  if (bgWorker) {
    bgWorker.onmessage = (e) => {
      const d = e.data;
      if (d.t === 'tick') {
        if (!isBackgroundModeActive) return;
        if (!isReallyHidden()) return; // 前景交給原生 rAF，完全不干涉
        const ts = performance.now();
        [...pendingRAF.keys()].forEach((id) => runRAF(id, ts, true));
      }
    };
    bgWorker.postMessage({ cmd: 'tick-start', ms: 16 }); // ~60 FPS
  }


  // ==========================================
  // 1. 職業與技能百科資料庫 (Job & Skills Database)
  // ==========================================
    // 各職業預設技能策略 (Focus / Banish)
  const DEFAULT_JOB_SETTINGS = {
    swordsman: {
      focus: ['狂擊', '怒爆'],
      banish: ['挑釁']
    },
    mage: {
      focus: ['火箭術', '冰箭術', '雷擊術'],
      banish: ['普通攻擊', '心靈爆破', '聖靈召喚', '火焰之壁', '火球術', '雷爆術', '冰凍術', '火狩']
    },
    archer: {
      focus: ['二連矢', '箭雨'],
      banish: ['後退迴避']
    },
    acolyte: {
      focus: ['治癒術', '神聖重擊'],
      banish: ['天使之光', '緩速術']
    },
    // 二轉職業預設專注/放逐配置 (相容台版 HANS 與國際版二轉)
    knight: {
      focus: ['騎乘攻擊', '衝鋒攻擊'],
      banish: ['反擊']
    },
    crusader: {
      focus: ['聖十字攻擊', '聖錘 十字星'],
      banish: ['自動防禦']
    },
    wizard: {
      focus: ['隕石術', '暴風雪', '怒雷強擊'],
      banish: ['火柱攻擊']
    },
    sage: {
      focus: ['地震術', '崩裂術'],
      banish: ['隨機技能']
    },
    hunter: {
      focus: ['閃電衝擊', '動物猛擊'],
      banish: ['睡魔陷阱']
    },
    bard: {
      focus: ['奧義箭亂舞', '戰鼓震天'],
      banish: ['洛奇的悲鳴']
    },
    priest: {
      focus: ['十字驅魔攻擊', '光耀之堂'],
      banish: ['暗之障壁']
    },
    monk: {
      focus: ['連環全身掌', '阿修羅霸凰拳'],
      banish: ['蓄氣']
    },
    assassin: {
      focus: ['音速投擲', '無影之牙'],
      banish: ['偽裝']
    },
    rogue: {
      focus: ['背刺', '潛擊'],
      banish: ['塗鴉']
    },
    blacksmith: {
      focus: ['旋風斧', '無視體型攻擊'],
      banish: ['尋找礦石']
    },
    alchemist: {
      focus: ['強酸攻擊', '火煙瓶投擲'],
      banish: ['生物調撥']
    },
    star_gladiator: {
      focus: ['太陽的溫暖', '太陽爆炸'],
      banish: ['融合']
    },
    soul_linker: {
      focus: ['艾斯麻', '凱阿希'],
      banish: ['艾斯提']
    },
    thief: {
      focus: ['施毒', '飛刀扇'],
      banish: ['噴砂', '撒菱']
    },
    merchant: {
      focus: ['金錢攻擊', '手推車衝撞'],
      banish: ['露天商店']
    },
    taekwon: {
      focus: ['旋風踢', '還擊踢'],
      banish: ['跑步']
    },
    ninja: {
      focus: ['投擲手裡劍', '火炎花'],
      banish: ['投擲苦無']
    },
    gunslinger: {
      focus: ['三連射', '亡命之徒'],
      banish: ['地面飄移']
    }
  };

  // 各職業預設推薦專注技能
  const JOB_DEFAULT_FOCUS = {
    swordsman: '狂擊, 怒爆, Bash, Magnum Break',
    mage: '火箭術, 冰箭術, 雷擊術, Fire Bolt, Cold Bolt, Lightning Bolt',
    archer: '二連矢, 箭雨, Double Strafe, Arrow Shower',
    acolyte: '治癒術, 聖光重擊, Heal, Holy Smite',
    thief: '施毒, 飛刀陣, Envenom, Fan of Knives',
    merchant: '金錢攻擊, 手推車衝撞, Mammonite, Cart Rush',
    taekwon: '旋風踢, 還擊踢, Tornado Kick, Counter Kick',
    ninja: '投擲手裡劍, 火炎花, Throw Shuriken, Flaming Petals',
    gunslinger: '三連射, 亡命之徒, Triple Action, Desperado'
  };

  const BASIC_ATTACK_SKILL = {
    id: 'basic_attack',
    name: '普通攻擊',
    en: 'Basic Attack',
    desc: '基礎普攻傷害、攻擊速度或武器升級 (普攻 / 攻擊：雙手長矛 / Attack / 攻擊:屬性附加)',
  };

  // ==========================================
  // 1.1 關卡道具與神祇百科資料庫 (In-Run Items Database)
  // 嚴格依據遊戲內圖書館 Wiki 與程式原始碼自動爬取提取 (51 種道具裝備)
  // 涵蓋：藥水 (Potion)、秘藥 (Elixir)、祝福 (Blessing)、料理 (Dish)、神祇 (Deity)
  // ==========================================
  const RUN_ITEMS_DATABASE = [
  {
    "id": "p_regen",
    "slot": "potion",
    "name_zh": "回復藥水",
    "name_en": "Regeneration Potion",
    "name_es": "Poción de regeneración",
    "icon": "501",
    "desc": "每 5 秒回復指定 HP"
  },
  {
    "id": "p_cd",
    "slot": "potion",
    "name_zh": "冷卻藥水",
    "name_en": "Cooldown Potion",
    "name_es": "Poción de enfriamiento",
    "icon": "656",
    "desc": "技能冷卻縮減 (Haste)"
  },
  {
    "id": "p_hp",
    "slot": "potion",
    "name_zh": "生命藥水",
    "name_en": "Life Potion",
    "name_es": "Poción de vida",
    "icon": "504",
    "desc": "最大生命百分比提升 (+% Max HP)"
  },
  {
    "id": "p_armor",
    "slot": "potion",
    "name_zh": "護甲藥水",
    "name_en": "Armor Potion",
    "name_es": "Poción de armadura",
    "icon": "502",
    "desc": "獲得固定護甲防禦值"
  },
  {
    "id": "p_area",
    "slot": "potion",
    "name_zh": "範圍藥水",
    "name_en": "Area Potion",
    "name_es": "Poción de área",
    "icon": "505",
    "desc": "技能作用範圍提升 (+% Area)"
  },
  {
    "id": "p_pickup",
    "slot": "potion",
    "name_zh": "採集藥水",
    "name_en": "Gathering Potion",
    "name_es": "Poción de recolección",
    "icon": "545",
    "desc": "物品拾取半徑增加 (+ m Pickup)"
  },
  {
    "id": "p_greed",
    "slot": "potion",
    "name_zh": "貪婪藥水",
    "name_en": "Potion of Greed",
    "name_es": "Poción de la avaricia",
    "icon": "546",
    "desc": "金幣獲得量提升 (+% Zeny)"
  },
  {
    "id": "p_discovery",
    "slot": "potion",
    "name_zh": "尋寶藥水",
    "name_en": "Potion of Discovery",
    "name_es": "Poción de descubrimiento",
    "icon": "501",
    "desc": "尋寶率 / 稀有掉落提升 (+% Discovery)"
  },
  {
    "id": "p_speed",
    "slot": "potion",
    "name_zh": "速度藥水",
    "name_en": "Speed Potion",
    "name_es": "Poción de velocidad",
    "icon": "12016",
    "desc": "角色移動速度提升 (+% Move Speed)"
  },
  {
    "id": "p_cast",
    "slot": "potion",
    "name_zh": "詠唱藥水",
    "name_en": "Casting Potion",
    "name_es": "Poción de casteo",
    "icon": "547",
    "desc": "技能詠唱速度縮減 (+% Cast Haste)"
  },
  {
    "id": "p_reach",
    "slot": "potion",
    "name_zh": "範圍藥水",
    "name_en": "Reach Potion",
    "name_es": "Poción de alcance",
    "icon": "503",
    "desc": "技能投射與攻擊距離提升 (+% Reach)"
  },
  {
    "id": "p_dmg",
    "slot": "potion",
    "name_zh": "傷害藥水",
    "name_en": "Damage Potion",
    "name_es": "Poción de daño",
    "icon": "657",
    "desc": "所有技能與普通傷害提升 (+% Damage)"
  },
  {
    "id": "e_crit",
    "slot": "elixir",
    "name_zh": "爆擊秘藥",
    "name_en": "Critical Elixir",
    "name_es": "Elixir de crítico",
    "icon": "645",
    "desc": "爆擊機率提升 (+% Critical Chance)"
  },
  {
    "id": "e_dmg",
    "slot": "elixir",
    "name_zh": "傷害秘藥",
    "name_en": "Damage Elixir",
    "name_es": "Elixir de daño",
    "icon": "7308",
    "desc": "所有傷害提升 (+% Damage)"
  },
  {
    "id": "e_hp",
    "slot": "elixir",
    "name_zh": "生命秘藥",
    "name_en": "Life Elixir",
    "name_es": "Elixir de vida",
    "icon": "607",
    "desc": "直接增加最大生命值 (+ HP)"
  },
  {
    "id": "e_critdmg",
    "slot": "elixir",
    "name_zh": "爆擊傷害秘藥",
    "name_en": "Critical Damage Elixir",
    "name_es": "Elixir de daño crítico",
    "icon": "522",
    "desc": "爆擊傷害倍率提升 (+% Crit Damage)"
  },
  {
    "id": "e_surprise",
    "slot": "elixir",
    "name_zh": "驚奇秘藥",
    "name_en": "Elixir of Surprise",
    "name_es": "Elixir de sorpresa",
    "icon": "12259",
    "desc": "尋寶率 / 發現率提升 (+% Discovery)"
  },
  {
    "id": "e_dot",
    "slot": "elixir",
    "name_zh": "持續傷害秘藥",
    "name_en": "Damage over Time Elixir",
    "name_es": "Elixir de daño en el tiempo",
    "icon": "506",
    "desc": "中毒、燃燒與流血傷害提升 (+% DoT)"
  },
  {
    "id": "e_dodge",
    "slot": "elixir",
    "name_zh": "迴避秘藥",
    "name_en": "Flee Elixir",
    "name_es": "Elixir de Flee",
    "icon": "525",
    "desc": "迴避率提升 (+% Flee)"
  },
  {
    "id": "e_cast",
    "slot": "elixir",
    "name_zh": "詠唱秘藥",
    "name_en": "Casting Elixir",
    "name_es": "Elixir de casteo",
    "icon": "12299",
    "desc": "技能詠唱速度縮減 (+% Cast Haste)"
  },
  {
    "id": "e_area",
    "slot": "elixir",
    "name_zh": "範圍秘藥",
    "name_en": "Area Elixir",
    "name_es": "Elixir de área",
    "icon": "12114",
    "desc": "技能範圍提升 (+% Area)"
  },
  {
    "id": "e_armor",
    "slot": "elixir",
    "name_zh": "護甲秘藥",
    "name_en": "Armor Elixir",
    "name_es": "Elixir de armadura",
    "icon": "526",
    "desc": "受到的所有傷害減免 (-% Damage Taken)"
  },
  {
    "id": "b_dmg",
    "slot": "blessing",
    "name_zh": "傷害祝福",
    "name_en": "Blessing of Damage",
    "name_es": "Bendición de daño",
    "icon": "12215",
    "desc": "全傷害大幅提升 (+% Damage)"
  },
  {
    "id": "b_regen",
    "slot": "blessing",
    "name_zh": "回復祝福",
    "name_en": "Blessing of Regeneration",
    "name_es": "Bendición de regeneración",
    "icon": "12303",
    "desc": "每 5 秒依最大生命百分比回血 (+% Max HP / 5s)"
  },
  {
    "id": "b_cd",
    "slot": "blessing",
    "name_zh": "冷卻祝福",
    "name_en": "Blessing of Cooldown",
    "name_es": "Bendición de enfriamiento",
    "icon": "12220",
    "desc": "技能冷卻大幅縮減 (+% Cooldown Haste)"
  },
  {
    "id": "b_lifesteal",
    "slot": "blessing",
    "name_zh": "吸血祝福",
    "name_en": "Vampiric Blessing",
    "name_es": "Bendición vampírica",
    "icon": "12279",
    "desc": "攻擊吸血機率與回復 (+% Lifesteal)"
  },
  {
    "id": "b_double",
    "slot": "blessing",
    "name_zh": "雙重詠唱祝福",
    "name_en": "Blessing of Double Cast",
    "name_es": "Bendición de doble casteo",
    "icon": "12219",
    "desc": "技能雙重詠唱機率 (+% Double Cast)"
  },
  {
    "id": "b_plenty",
    "slot": "blessing",
    "name_zh": "豐饒祝福",
    "name_en": "Blessing of Plenty",
    "name_es": "Bendición de la abundancia",
    "icon": "12315",
    "desc": "金幣獲得量與尋寶率雙重提升 (+% Zeny & Discovery)"
  },
  {
    "id": "b_cast",
    "slot": "blessing",
    "name_zh": "詠唱祝福",
    "name_en": "Blessing of Casting",
    "name_es": "Bendición de casteo",
    "icon": "717",
    "desc": "詠唱速度大幅加快 (+% Cast Haste)"
  },
  {
    "id": "b_area",
    "slot": "blessing",
    "name_zh": "範圍祝福",
    "name_en": "Blessing of Area",
    "name_es": "Bendición de área",
    "icon": "715",
    "desc": "技能範圍大幅擴大 (+% Area)"
  },
  {
    "id": "b_reach",
    "slot": "blessing",
    "name_zh": "範圍祝福",
    "name_en": "Blessing of Reach",
    "name_es": "Bendición de alcance",
    "icon": "686",
    "desc": "攻擊射程大幅增加 (+% Reach)"
  },
  {
    "id": "b_wisdom",
    "slot": "blessing",
    "name_zh": "智慧祝福",
    "name_en": "Blessing of Wisdom",
    "name_es": "Bendición de la sabiduría",
    "icon": "7433",
    "desc": "擊殺怪物獲得經驗值提升 (+% EXP)"
  },
  {
    "id": "g_avarice",
    "slot": "deity",
    "name_zh": "貪欲之神",
    "name_en": "Deity of Avarice",
    "name_es": "Deity de la avaricia",
    "icon": "2630",
    "desc": "獲得巨額金幣提升 (+% Zeny)"
  },
  {
    "id": "g_war",
    "slot": "deity",
    "name_zh": "戰神",
    "name_en": "Deity of War",
    "name_es": "Deity de la guerra",
    "icon": "1530",
    "desc": "大幅提升全傷害與爆擊率 (+% Dmg & Crit)"
  },
  {
    "id": "g_executioner",
    "slot": "deity",
    "name_zh": "行刑之神",
    "name_en": "Deity of the Executioner",
    "name_es": "Deity del verdugo",
    "icon": "1413",
    "desc": "爆擊率與爆擊傷害雙重強化 (+% Crit & Crit Dmg)"
  },
  {
    "id": "g_might",
    "slot": "deity",
    "name_zh": "剛力之神",
    "name_en": "Deity of Might",
    "name_es": "Deity de la fuerza",
    "icon": "2629",
    "desc": "增加力量 (STR) 與物理傷害 (+ STR & Dmg)"
  },
  {
    "id": "g_thought",
    "slot": "deity",
    "name_zh": "冥思之神",
    "name_en": "Deity of Thought",
    "name_es": "Deity del pensamiento",
    "icon": "6599",
    "desc": "增加智力 (INT) 與魔法/治療傷害 (+ INT & Dmg)"
  },
  {
    "id": "g_memory",
    "slot": "deity",
    "name_zh": "回憶之神",
    "name_en": "Deity of Memory",
    "name_es": "Deity de la memoria",
    "icon": "6600",
    "desc": "增加靈巧 (DEX) 與加速詠唱 (+ DEX & Cast)"
  },
  {
    "id": "g_bulwark",
    "slot": "deity",
    "name_zh": "堅壁之神",
    "name_en": "Deity of the Bulwark",
    "name_es": "Deity del baluarte",
    "icon": "2357",
    "desc": "大幅提升護甲與最大生命 (+ Armor & HP%)"
  },
  {
    "id": "g_wind",
    "slot": "deity",
    "name_zh": "風之神",
    "name_en": "Deity of the Wind",
    "name_es": "Deity del viento",
    "icon": "2410",
    "desc": "提升移動速度與迴避率 (+ Speed & Flee)"
  },
  {
    "id": "g_life",
    "slot": "deity",
    "name_zh": "生機之神",
    "name_en": "Deity of Life",
    "name_es": "Deity de la vida",
    "icon": "2353",
    "desc": "生命持續回復與最大生命提升 (+ Regen & HP%)"
  },
  {
    "id": "g_wisdom",
    "slot": "deity",
    "name_zh": "睿智之神",
    "name_en": "Deity of Wisdom",
    "name_es": "Deity de la sabiduría",
    "icon": "7019",
    "desc": "全域經驗值大幅加成 (+% EXP)"
  },
  {
    "id": "g_binding",
    "slot": "deity",
    "name_zh": "禁錮之神",
    "name_en": "Deity of Binding",
    "name_es": "Deity de la atadura",
    "icon": "7058",
    "desc": "大幅擴大技能範圍與全傷害 (+ Area & Dmg)"
  },
  {
    "id": "g_trickery",
    "slot": "deity",
    "name_zh": "詐術之神",
    "name_en": "Deity of Trickery",
    "name_es": "Deity del engaño",
    "icon": "1262",
    "desc": "大幅增加迴避率與爆擊率 (+ Flee & Crit)"
  },
  {
    "id": "g_torment",
    "slot": "deity",
    "name_zh": "折磨神格",
    "name_en": "Deity of Torment",
    "name_es": "Deity del tormento",
    "icon": "2678",
    "desc": "中毒/燃燒/流血持續傷害與全傷害提升 (+ DoT & Dmg)"
  },
  {
    "id": "d_str",
    "slot": "dish",
    "name_zh": "STR 料理",
    "name_en": "STR Dish",
    "name_es": "Plato de STR",
    "icon": "12202",
    "desc": "料理：+ 力量 (STR)"
  },
  {
    "id": "d_agi",
    "slot": "dish",
    "name_zh": "AGI 料理",
    "name_en": "AGI Dish",
    "name_es": "Plato de AGI",
    "icon": "12203",
    "desc": "料理：+ 敏捷 (AGI)"
  },
  {
    "id": "d_vit",
    "slot": "dish",
    "name_zh": "VIT 料理",
    "name_en": "VIT Dish",
    "name_es": "Plato de VIT",
    "icon": "12207",
    "desc": "料理：+ 體質 (VIT)"
  },
  {
    "id": "d_int",
    "slot": "dish",
    "name_zh": "INT 料理",
    "name_en": "INT Dish",
    "name_es": "Plato de INT",
    "icon": "12204",
    "desc": "料理：+ 智力 (INT)"
  },
  {
    "id": "d_dex",
    "slot": "dish",
    "name_zh": "DEX 料理",
    "name_en": "DEX Dish",
    "name_es": "Plato de DEX",
    "icon": "12205",
    "desc": "料理：+ 靈巧 (DEX)"
  },
  {
    "id": "d_luk",
    "slot": "dish",
    "name_zh": "LUK 料理",
    "name_en": "LUK Dish",
    "name_es": "Plato de LUK",
    "icon": "12206",
    "desc": "料理：+ 幸運 (LUK)"
  }
];

  /**
   * 圖書館 Wiki 動態爬蟲 (當遊戲內開啟 #wiki 介面時自動同步更新道具、技能與神祇資訊)
   * 支援爬取 #wiki 所有項目與核心神祇（包含普通攻擊神祇）
   */
  function crawlWikiItems() {
    try {
      // 1. 常規道具與神祇項目爬取 (.wk-item)
      const wikiItems = document.querySelectorAll('#wiki .wk-item, #wiki .wk-slot-box .wk-item');
      if (wikiItems.length > 0) {
        wikiItems.forEach(el => {
          const bEl = el.querySelector('b');
          const smallEl = el.querySelector('small');
          const imgEl = el.querySelector('img');
          const name = bEl?.textContent?.trim() || '';
          const desc = smallEl?.textContent?.trim() || '';
          if (!name) return;

          const isDeityItem = name.toLowerCase().includes('deity') || name.includes('神祇') || desc.toLowerCase().includes('deity') || desc.includes('神祇');
          const found = RUN_ITEMS_DATABASE.find(it => it.name_zh === name || it.name_en === name || it.name_es === name);
          if (found) {
            if (desc && (!found.desc || found.desc.length < desc.length)) {
              found.desc = desc;
            }
            if (isDeityItem && found.slot !== 'deity') {
              found.slot = 'deity';
            }
          } else {
            RUN_ITEMS_DATABASE.push({
              id: name.toLowerCase().replace(/[^a-z0-9_]/g, '_'),
              slot: isDeityItem ? 'deity' : 'item',
              name_zh: name,
              name_en: name,
              name_es: name,
              icon: '',
              desc: desc
            });
          }
        });
      }

      // 2. 職業技能神祇列表爬取 (.wk-deity-list .wk-deity-sk)
      // 依據 Wiki 原生結構: .wk-deity-hd 包含技能名稱，ul[data-dsk] 包含加成效果
      const deitySkillCards = document.querySelectorAll('#wiki .wk-deity-list .wk-deity-sk');
      if (deitySkillCards.length > 0) {
        deitySkillCards.forEach(skCard => {
          const bEl = skCard.querySelector('.wk-deity-hd b') || skCard.querySelector('b');
          const ulEl = skCard.querySelector('ul[data-dsk]');
          const rawName = bEl?.textContent?.trim() || '';
          if (!rawName) return;

          const cleanName = rawName.replace(/deity/i, '').trim();
          const dskId = ulEl?.getAttribute('data-dsk') || cleanName.toLowerCase().replace(/[^a-z0-9_]/g, '_');
          const effectDesc = Array.from(skCard.querySelectorAll('li')).map(li => li.textContent.trim()).join('；');

          // 若在當前職業技能庫中，自動豐富該技能的神祇描述
          for (const jobKey of Object.keys(JOB_DATABASE)) {
            const job = JOB_DATABASE[jobKey];
            if (job && Array.isArray(job.skills)) {
              const matchedSkill = job.skills.find(s => s.id === dskId || s.name === cleanName || cleanName.includes(s.name) || s.name.includes(cleanName));
              if (matchedSkill && effectDesc) {
                matchedSkill.deityDesc = effectDesc;
              }
            }
          }
        });
      }
    } catch (e) {
      console.warn('[RO Controller] 圖書館 Wiki 道具與神祇爬取例外:', e);
    }
  }

  // ==========================================
  // 1.2 多國語言支援字典 (i18n Localization Database)
  // 支援繁體中文 (zh, 預設) 與 英文 (en)
  // ==========================================
  const I18N = {
    zh: {
      title: 'RO Survivors 控制中心',
      status_title: '狀態:',
      status_running: '控制中心運作中...',
      status_standby: '待命中 (未啟動)',
      btn_start: '▶️ 啟動運作',
      btn_stop: '🛑 停止運作',
      current_job: '🎭 當前職業',
      target_stage: '🗺️ 目標挑戰關卡',
      target_chapter: '📖 目標章節 (台版)',
      target_lap: '🔄 目標周目 (台版)',
      lap_auto: '🔄 維持當前 (不主動切換)',
      lap_latest: '🚀 自動挑戰最新已解鎖周目',
      lap_1: '一周目',
      lap_2: '二周目',
      lap_3: '三周目',
      lap_4: '四周目',
      lap_5: '五周目',
      lap_6: '六周目',
      lap_7: '七周目',
      lap_8: '八周目',
      lap_9: '九周目',
      lap_10: '十周目',
      ch_auto: '📖 維持當前/自動',
      ch_1: '第一章',
      ch_2: '第二章',
      ch_3: '第三章',
      ch_4: '第四章',
      ch_99: '副本',
      levelup_mode: '⚡ 升級方式 (出發設定)',
      levelup_instant: '⚡ 立即升級 (每級暫停)',
      levelup_accumulate: '📦 累積升級 (整批選卡)',
      auto_open_bank: '自動開啟累積批次選卡 (按 B)',
      bank_trigger_mode: '批次開啟排程策略',
      bank_mode_immediate: '即時開啟 (累積即開)',
      bank_mode_interval_30: '每 30 秒批次開啟',
      bank_mode_interval_60: '每 60 秒批次開啟',
      open_diff_modal: '🗺️ 關卡、周目與難度配置...',
      stage_config_modal: '🗺️ 出發關卡與難度配置',
      stage_summary_label: '🎯 當前出發配置摘要',
      btn_config_stage: '🗺️ 配置出發關卡與難度...',
      bank_trigger_freq: '開啟間隔頻率',
      bank_immediate_tip: '偵測到升級點數時立即開啟選卡',
      bank_30s_tip: '每隔 30 秒批次開啟累積之選卡',
      bank_60s_tip: '每隔 60 秒批次開啟累積之選卡',
      auto_festival: '🏮 優先循環燈籠節活動 (洛陽)',
      auto_festival_gacha: '🎰 燈籠節自動扭蛋 (優先 x9/極速跳過動畫)',
      festival_skip_anim: '⚡ 燈籠節扭蛋極速跳過動畫',
      auto_lobby: '🌐 自動隨機選大廳 (避開滿員)',
      auto_resume: '⏸️ 自動解除暫停 (切分頁/ESC)',
      background_mode: '🔄 允許縮小與切頁 (背景運行)',
      background_mode_tip: '使用 Web Worker 與 rAF 接管機制，在最小化視窗或切換到其他分頁時依然保持 60 FPS 持續推進遊戲與戰鬥',
      auto_login: '🔑 自動登入與選角色 (斷線/重載)',
      auto_login_tip: '當維護重啟、斷線、閒置超時或重新整理回到大廳畫面時，自動點擊開始、選擇指定角色槽位並進入遊戲，進入大廳後自動恢復運作',
      char_slot_label: '👤 角色槽位編號 (1~15)',
      char_slot_tip: '從左上第一排第一格為1，往右為2，到底後換至第二排第一列，以此類推 (1~15)',
      auto_reload_lobby: '🔄 大廳卡死重整 (4分鐘)',
      auto_reload_lobby_tip: '當控制中心啟動且卡在普隆德拉大廳超過 4 分鐘未動作時，自動重整整個網頁 (F5) 防卡死。開啟時請注意若伺服器人數過多可能需要排隊。',
      confirm_auto_reload_lobby: '⚠️ 警告提示：\n開啟「大廳超時 4 分鐘自動重整」後，若在普隆德拉大廳卡住或超過 4 分鐘無動作，將會自動重新整理整個網頁（F5）。\n\n請特別注意：若遇伺服器人數過多或熱門時段，重新進入遊戲可能需要「排隊」重新進場！\n\n是否確定要開啟此功能？',
      auto_enter_map: '⚔️ 自動進入地圖',
      party_feature: '👥 組隊功能 (求穩模式)',
      party_feature_tip: '開啟組隊功能。隊長模式自動邀請勾選好友並帶隊進場；隊員模式原地待命自動同意入隊與出發確認。場次結束全員自動退隊以利重新組隊。',
      party_role: '組隊定位：',
      role_leader: '👑 隊長 (邀請名單成員 & 帶隊進場)',
      role_member: '🤝 隊員 (自動同意邀請 & 等候進場)',
      member_info_desc: '🤝 隊員模式：在大廳原地待命，自動同意隊長邀請與出發確認。場次結束後自動退隊等待下一輪邀請。',
      target_teammates: '目標隊友 (勾選自動邀請):',
      refresh_friends: '🔄 刷新好友',
      add_friend_placeholder: '手動新增好友ID...',
      add_friend_btn: '新增',
      btn_reset_solo: '🔄 一鍵重設單人模式 (清空組隊狀態)',
      tip_reset_solo: '若組隊結束後想立即以單人模式進行遊戲，點此可強制退出隊伍、重設單人狀態並開啟自動進入地圖，徹底防止卡死',
      auto_pick_card: '🃏 自動升級選卡',
      stealth_pick_card: '🥷 隱藏選卡介面 (背景自動選擇)',
      stealth_pick_tip: '開啟後，當副本內升級或開啟寶箱時，選卡介面將以透明隱藏方式在背景自動為您選好技能與道具，不遮擋戰鬥視野',
      auto_reroll: '🎲 智慧重刷 (先單張後全部)',
      auto_reroll_tip: '在選技能時，若畫面上沒有專注技能，優先使用單張重刷；若單張重刷用完還是沒有想要的卡片，則使用『重刷全部』',
      pick_delay: '⏱️ 擬人選卡延遲 (ms)',
      auto_loot_roll: '🎁 自動組隊分寶 (Loot Roll)',
      loot_mode: '分寶策略',
      loot_greed_need: '💎 傳奇Need / 其餘Greed',
      loot_all_greed: '🟡 全部 Greed (貪婪)',
      loot_all_pass: '🟢 全部 Pass (放棄讓裝)',
      auto_restart: '🔄 結算自動重啟',
      test_btn: '🧪 立即測試選卡、級別與特權分析',
      history_btn: '📜 技能與道具選擇紀錄',
      stats_runs: '🎮 進圖',
      stats_victories: '🏆 通關',
      stats_deaths: '💀 失敗',
      stats_aborted: '🚪 中斷',
      stats_reset: '重設',
      stats_reset_btn: '🧹 重設',
      stats_reset_tooltip: '點擊立即清除並重設所有統計數據（進圖、通關、失敗、中斷次數）',
      stats_tooltip: '雙擊可重設所有統計數據（進圖、通關、失敗、中斷次數）',
      confirm_reset_stats: '是否確定重設所有統計數據（包含進圖、通關、失敗、中斷次數）？',
      stats_reset_toast: '統計數據已重設為 0',
      developer: '開發者',
      dev_info: '南半球火星兔子工程師 🚀',
      buy_coffee: '請兔子喝杯咖啡 (Ko-fi)',
      open_skills_config: '🎯 點此彈出【各職業專屬技能】專注與放逐設定視窗',
      open_items_config: '🎒 點此彈出【關卡道具/神祇】專注與放逐設定視窗',
      modal_rarity_first: '⭐ 級別優先',
      modal_rarity_first_tip: '專注技能出現時，以品質（傳說>史詩>稀有>優良>普通）為第一順位；若關閉則以詞綴偏好為第一順位',
      modal_fill_slots_first: '🔒 優先填滿技能',
      modal_fill_slots_first_tip: '開啟時：等 4 格技能槽填滿後才開始執行放逐；關閉時：只要出現放逐名單的技能立即執行放逐！',
      switch_lang_btn: '🌐 語言 / Language: 中文',
      switched_toast: '🌐 介面語言已切換為：繁體中文',
      // 彈窗通用
      modal_close: '完成並關閉',
      modal_focus: '🎯 專注 (Focus)',
      modal_normal: '⚪ 正常',
      modal_banish: '🚫 放逐 (Banish)',
      modal_reset: '重置',
      modal_search_placeholder: '搜尋名稱或效果...',
      // 道具彈窗
      items_modal_title: '🎒 關卡道具與神祇百科配置',
      items_slot_all: '全部 (51)',
      items_slot_potion: '藥水 (12)',
      items_slot_elixir: '秘藥 (10)',
      items_slot_blessing: '祝福 (10)',
      items_slot_dish: '料理 (6)',
      items_slot_deity: '神祇 (13)',
      items_farm_preset: '💰 打寶專注 (4打寶+護甲神祇)',
      items_cd_preset: '⏱️ 技能冷卻 (冷卻/詠唱/回憶之神)',
      items_dmg_preset: '💥 傷害輸出 (傷害/爆擊/戰神)',
      items_tank_preset: '🛡️ 肉盾生存 (生命/護甲/減傷/堅壁之神)',
      items_recommended: '⭐ 推薦核心 (冷卻/傷害/爆擊)',
      items_reset_all: '⚪ 全部恢復正常',
      items_never_replace_deity: '🚫 不要替換神祇 (已有神祇時不再更換)',
      items_never_replace_deity_tip: '開啟時，若身上已裝備任何神祇，選卡時將不再選擇新神祇，防止原有神祇（如貪欲之神）被洗掉。',
      // 戰鬥自動走位
      auto_movement: '🏃 戰鬥自動走位 (智慧拾取/風箏)',
      auto_movement_tip: '戰鬥中自動尋路拾取地面掉落之磁鐵、金寶箱、卡片、神裝、寵物蛋、緊急吃肉求生，無寶物時智慧防守或拉打風箏 (預設開啟)',
      movement_mode: '走位模式：',
      mode_smart_loot: '🏃 智慧走位 (避群/躲招/低血尋肉/首領輸出)',
      mode_orbital: '🌀 圓周風箏 (繞圈拉打，兼顧拾寶)',
      mode_stationary_defense: '🛡️ 定點防守 (原地蓄力，僅吃肉救命)',
      kiting_radius: '風箏半徑：',
      kiting_radius_tip: '圓周風箏拉打時圍繞戰鬥中心點的巡航半徑 (100px ~ 1000px，預設 800px)',
      // 技能彈窗
      skills_modal_title: '⭐ 職業技能優先與不選策略配置',
      skills_affix_pref: '✨ 技能升級詞綴偏好優先順位 (點擊切換/選取):',
      skills_tip: '💡 提示：點擊按鈕可即時切換「專注 (×3 出現率)」、「放逐 (移出抽卡池)」或「正常」狀態。'
    },
    en: {
      title: 'RO Survivors Controller',
      status_title: 'Status:',
      status_running: 'Controller Running...',
      status_standby: 'Controller Standby (Idle)',
      btn_start: '▶️ Start Controller',
      btn_stop: '🛑 Stop Controller',
      current_job: '🎭 Current Class',
      target_stage: '🗺️ Target Stage',
      target_chapter: '📖 Chapter (HANS)',
      target_lap: '🔄 Lap/Cycle (HANS)',
      lap_auto: '🔄 Current (Do not change)',
      lap_latest: '🚀 Auto Highest Unlocked Lap',
      lap_1: 'Lap 1',
      lap_2: 'Lap 2',
      lap_3: 'Lap 3',
      lap_4: 'Lap 4',
      lap_5: 'Lap 5',
      lap_6: 'Lap 6',
      lap_7: 'Lap 7',
      lap_8: 'Lap 8',
      lap_9: 'Lap 9',
      lap_10: 'Lap 10',
      ch_auto: '📖 Current / Auto',
      ch_1: 'Chapter 1',
      ch_2: 'Chapter 2',
      ch_3: 'Chapter 3',
      ch_4: 'Chapter 4',
      ch_99: 'Raid',
      levelup_mode: '⚡ Level-up Mode',
      levelup_instant: '⚡ Instant (Pause per level)',
      levelup_accumulate: '📦 Accumulate (Batch open)',
      auto_open_bank: 'Auto open banked upgrades (Key B)',
      bank_trigger_mode: 'Banked Open Schedule',
      bank_mode_immediate: 'Immediate (Open on bank)',
      bank_mode_interval_30: 'Every 30 Seconds',
      bank_mode_interval_60: 'Every 60 Seconds (1 min)',
      open_diff_modal: '🗺️ Stage, Lap & Difficulty Settings...',
      stage_config_modal: '🗺️ Stage & Difficulty Settings',
      stage_summary_label: '🎯 Departure Config Summary',
      btn_config_stage: '🗺️ Configure Stage & Difficulty...',
      bank_trigger_freq: 'Open Frequency',
      bank_immediate_tip: 'Open immediately on bank points',
      bank_30s_tip: 'Batch open banked upgrades every 30s',
      bank_60s_tip: 'Batch open banked upgrades every 60s',
      auto_festival: '🏮 Loop Lantern Festival (Louyang)',
      auto_festival_gacha: '🎰 Auto Festival Gacha (Priority x9 / Skip Anim)',
      festival_skip_anim: '⚡ Skip Festival Gacha Animations',
      auto_lobby: '🌐 Auto Select Lobby (Avoid full)',
      auto_resume: '⏸️ Auto Resume (Tab/ESC)',
      background_mode: '🔄 Background Mode (Minimize/Tab)',
      background_mode_tip: 'Uses Web Worker & rAF interception to keep the game running at 60 FPS when minimized or switched to another tab',
      auto_login: '🔑 Auto Login & Character Select',
      auto_login_tip: 'Automatically reconnects, enters splash, selects specified character slot and enters the lobby after disconnect or reload, resuming automation seamlessly',
      char_slot_label: '👤 Character Slot (1~15)',
      char_slot_tip: 'Counted from top-left as 1, moving rightwards as 2, wrapping to next row (1~15)',
      auto_reload_lobby: '🔄 Lobby Idle Reload (4 mins)',
      auto_reload_lobby_tip: 'Automatically refreshes the page (F5) if stuck in the lobby for over 4 minutes while controller is active. Note: may require queuing during peak hours.',
      confirm_auto_reload_lobby: '⚠️ Warning:\nWhen enabled, the page will automatically refresh (F5) if idle or stuck in the lobby for over 4 minutes while controller is running.\n\nPlease note: If the server is crowded during peak hours, you may need to wait in a queue to re-enter.\n\nAre you sure you want to enable this feature?',
      auto_enter_map: '⚔️ Auto Enter Map',
      party_feature: '👥 Party Automation',
      party_feature_tip: 'Enable party automation. Leader automatically invites checked friends and leads; Member stands by, auto-accepts invites and follows. All members cleanly leave party after match.',
      party_role: 'Party Role:',
      role_leader: '👑 Leader (Invites & Leads)',
      role_member: '🤝 Member (Auto Accepts & Follows)',
      member_info_desc: '🤝 Member Mode: Stands by in lobby, automatically accepts party invites and ready checks. Cleanly leaves party after run to await next invite.',
      target_teammates: 'Target Friends (Auto-invite):',
      refresh_friends: '🔄 Refresh Friends',
      add_friend_placeholder: 'Add friend by ID...',
      add_friend_btn: 'Add',
      btn_reset_solo: '🔄 Reset to Solo Mode',
      tip_reset_solo: 'Force leave any party and switch back to solo mode with auto-enter map enabled to prevent any lobby lockup',
      auto_pick_card: '🃏 Auto Pick Cards',
      stealth_pick_card: '🥷 Stealth Pick Cards (Background Auto)',
      stealth_pick_tip: 'When enabled, level-up and chest selection modals are visually hidden while the helper automatically picks skills/items in the background without blocking combat view.',
      auto_reroll: '🎲 Smart Reroll (Single then All)',
      auto_reroll_tip: 'When selecting skills, if no focused skills appear, prioritize single-card reroll. If single rerolls run out, use "Reroll All".',
      pick_delay: '⏱️ Human-like Pick Delay (ms)',
      auto_loot_roll: '🎁 Auto Loot Roll',
      loot_mode: 'Roll Strategy',
      loot_greed_need: '💎 Need Legendary / Greed Rest',
      loot_all_greed: '🟡 All Greed',
      loot_all_pass: '🟢 All Pass',
      auto_restart: '🔄 Auto Restart on Game Over',
      test_btn: '🧪 Test Card Pick & Privileges Diagnostic',
      history_btn: '📜 Skill & Item Pick History',
      stats_runs: '🎮 Runs',
      stats_victories: '🏆 Clear',
      stats_deaths: '💀 Defeat',
      stats_aborted: '🚪 Exit',
      stats_reset: 'Reset',
      stats_reset_btn: '🧹 Reset',
      stats_reset_tooltip: 'Click to clear and reset all statistics (runs, clear, defeats, exits)',
      stats_tooltip: 'Double click to reset all statistics (runs, clear, defeats, exits)',
      confirm_reset_stats: 'Are you sure you want to reset all statistics (runs, clear, defeats, exits)?',
      stats_reset_toast: 'Statistics have been reset to 0',
      developer: 'Developer',
      dev_info: 'Martian Rabbit in S. Hemisphere 🚀',
      buy_coffee: 'Buy me a coffee on Ko-fi',
      open_skills_config: '🎯 Click to Configure Class Skills (Focus & Banish)',
      open_items_config: '🎒 Click to Configure In-Run Items & Deities',
      modal_rarity_first: '⭐ Rarity First',
      modal_rarity_first_tip: 'When focus skills appear, rank by rarity first (Legendary > Epic > Rare > Good > Normal); if disabled, rank by affix preferences first',
      modal_fill_slots_first: '🔒 Fill Slots First',
      modal_fill_slots_first_tip: 'When enabled: waits until all 4 skill slots are full before banishing; when disabled: banishes target skills immediately!',
      switch_lang_btn: '🌐 Language / 語言: English',
      switched_toast: '🌐 Interface language switched to: English',
      // Modals
      modal_close: 'Done & Close',
      modal_focus: '🎯 Focus',
      modal_normal: '⚪ Normal',
      modal_banish: '🚫 Banish',
      modal_reset: 'Reset',
      modal_search_placeholder: 'Search name or effect...',
      // Items Modal
      items_modal_title: '🎒 In-Run Items & Deities Configuration',
      items_slot_all: 'All (51)',
      items_slot_potion: 'Potions (12)',
      items_slot_elixir: 'Elixirs (10)',
      items_slot_blessing: 'Blessings (10)',
      items_slot_dish: 'Dishes (6)',
      items_slot_deity: 'Deities (13)',
      items_farm_preset: '💰 Loot Farming (4 Loot + Bulwark)',
      items_cd_preset: '⏱️ Cooldown (CD/Cast + Memory)',
      items_dmg_preset: '💥 Damage Focus (Dmg/Crit + War)',
      items_tank_preset: '🛡️ Tank Focus (HP/Armor + Bulwark)',
      items_recommended: '⭐ Recommended (CD/Dmg/Crit)',
      items_reset_all: '⚪ Reset All Normal',
      items_never_replace_deity: '🚫 Never Replace Deity (Keep equipped)',
      items_never_replace_deity_tip: 'When enabled, if any Deity is already equipped, newly offered Deities in chest cards will NOT be selected, protecting your current Deity.',
      // Battle Movement
      auto_movement: '🏃 Battle Auto-Movement (Smart Loot & Kite)',
      auto_movement_tip: 'Automatically move to collect magnets, chests, cards, gear, pet eggs, eat meat when low HP, and kite/hold position (Default: Enabled)',
      movement_mode: 'Movement Mode:',
      mode_smart_loot: '🏃 Smart Movement (Avoid swarms/skills, meat rescue, boss DPS)',
      mode_orbital: '🌀 Orbital Kiting (Circle kite & collect)',
      mode_stationary_defense: '🛡️ Stationary Defense (Stand still, eat meat)',
      kiting_radius: 'Kiting Radius:',
      kiting_radius_tip: 'Radius in pixels for orbital circle strafing (100px ~ 1000px, default 800px)',
      // Skills Modal
      skills_modal_title: '🎯 Class Skills Focus & Banish Settings',
      skills_affix_pref: '✨ Skill Upgrade Affix Preferences (Click to toggle):',
      skills_tip: '💡 Tip: Click buttons to toggle Focus (×3 appearance rate), Banish (remove from pool), or Normal.'
    }
  };

  function t(key) {
    const lang = config.lang || 'zh';
    return (I18N[lang] && I18N[lang][key]) || (I18N['zh'] && I18N['zh'][key]) || key;
  }

    // ==========================================
  // 1.2 技能升級詞綴偏好資料庫 (Skill Affix Preferences)
  // ==========================================
  const AFFIX_DEFINITIONS = [
    {
      id: 'targets',
      name: '🎯 額外目標 (+Targets)',
      badge: '+目標',
      desc: '優先選擇增加目標數、穿透或貫穿之詞綴 (+Targets, 穿透, 貫穿, a la vez)',
      keywords: ['目標', '穿透', '貫穿', 'targets', 'target', 'objetivos', 'objetivo', 'alvo', 'a la vez']
    },
    {
      id: 'cooldown',
      name: '⏱️ 冷卻縮減 (Cooldown / Haste)',
      badge: '冷卻縮減',
      desc: '優先選擇減少技能冷卻時間、提升施放頻率之詞綴 (冷卻縮減, Haste, 技能冷卻)',
      keywords: ['冷卻', '冷卻縮減', '技能冷卻', '急速', '加速', 'cooldown', 'cd', 'haste', 'celeridad', 'recarga', 'enfriamiento']
    },
    {
      id: 'damage',
      name: '💥 傷害提升 (Damage Bonus)',
      badge: '傷害提升',
      desc: '優先選擇增加傷害百分比、基礎攻擊力之詞綴 (傷害 +%, 基礎傷害, Damage)',
      keywords: ['傷害', '基礎傷害', '攻擊力', 'damage', 'dmg', 'daño', 'dano']
    },
    {
      id: 'count',
      name: '🏹 投射物/次數 (+Count / Projectiles)',
      badge: '+投射物/次數',
      desc: '優先選擇增加投射物數量、彈射或連擊次數之詞綴 (+1 投射物, 次數 +1)',
      keywords: ['投射物', '次數', '數量', '彈射', '連擊', 'count', 'projectiles', 'projectile', 'proyectil', 'proyectiles', 'disparos']
    },
    {
      id: 'area',
      name: '🌐 技能範圍 (Area / Range)',
      badge: '範圍擴大',
      desc: '優先選擇擴大技能影響面積、爆炸半徑或距離之詞綴 (範圍 +%, Area)',
      keywords: ['範圍', '面積', '距離', '爆炸半徑', 'area', 'área', 'range', 'alcance', 'radio']
    },
    {
      id: 'crit',
      name: '⚡ 暴擊加成 (Crit / Critical)',
      badge: '暴擊加成',
      desc: '優先選擇提升暴擊機率或暴擊傷害倍率之詞綴 (暴擊傷害, 暴擊率, Crit)',
      keywords: ['暴擊', '暴擊率', '暴擊傷害', 'crit', 'crítico', 'critical']
    },
    {
      id: 'cast',
      name: '🌪️ 詠唱速度 (Cast Speed)',
      badge: '詠唱速度',
      desc: '優先選擇加快詠唱速度、減少詠唱時間之詞綴 (詠唱速度, Cast Speed)',
      keywords: ['詠唱', '施法速度', '吟唱', 'cast', 'casteo', 'conjuração']
    }
  ];

  const JOB_DATABASE = {
    swordsman: {
      name: '劍士 (Swordsman)',
      icon: '⚔️',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'bash', name: '狂擊', en: 'Bash', desc: '近戰強力單體打擊，可暈眩' },
        { id: 'magnum', name: '怒爆', en: 'Magnum Break', desc: '火屬性範圍爆破擊退' },
        { id: 'sword_dance', name: '劍舞', en: 'Sword Dance', desc: '迴旋斬擊周圍所有敵人' },
        { id: 'shield_bash', name: '盾牌衝擊', en: 'Shield Bash', desc: '以盾牌猛擊目標' },
        { id: 'endure', name: '霸體', en: 'Endure', desc: '提升魔防與受擊不中斷' },
        { id: 'hp_recovery', name: '快速恢復', en: 'Increase HP Recovery', desc: '提升 HP 自然恢復' },
        { id: 'provoke', name: '挑釁', en: 'Provoke', desc: '降低怪物防禦提高受傷' },
        { id: 'demoralizing_shout', name: '降低士氣的吶喊', en: 'Demoralizing Shout', desc: '削弱周圍怪物攻擊' }
      ]
    },
    mage: {
      name: '魔法師 (Mage)',
      icon: '🔮',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'firebolt', name: '火箭術', en: 'Fire Bolt', desc: '發射連續火箭轟炸' },
        { id: 'coldbolt', name: '冰箭術', en: 'Cold Bolt', desc: '發射冰箭並緩速敵人' },
        { id: 'lightning', name: '雷擊術', en: 'Lightning Bolt', desc: '召喚雷電貫穿單體' },
        { id: 'thunderstorm', name: '雷爆術', en: 'Thunderstorm', desc: '大範圍雷雲持續轟頂' },
        { id: 'soul_strike', name: '聖靈召喚', en: 'Soul Strike', desc: '發射多枚念屬性靈魂彈' },
        { id: 'napalm', name: '心靈爆破', en: 'Napalm Beat', desc: '念動力波範圍打擊' },
        { id: 'fire_wall', name: '火焰之壁', en: 'Fire Wall', desc: '在地面設置火柱阻擋怪物' },
        { id: 'frost_diver', name: '冰凍術', en: 'Frost Diver', desc: '寒氣冰凍周圍敵人' },
        { id: 'sight', name: '火狩', en: 'Sight', desc: '召喚火球環繞守護' }
      ]
    },
    archer: {
      name: '弓箭手 (Archer)',
      icon: '🏹',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'double_strafe', name: '二連矢', en: 'Double Strafe', desc: '射出兩支強勁箭矢' },
        { id: 'arrow_shower', name: '箭雨', en: 'Arrow Shower', desc: '對目標區域發射箭雨' },
        { id: 'arrow_rain', name: '箭矢暴雨', en: 'Arrow Rain', desc: '大範圍持續落箭' },
        { id: 'arrow_repel', name: '衝鋒箭', en: 'Arrow Repel', desc: '擊退敵人的強效射擊' },
        { id: 'fire_arrow', name: '火焰箭', en: 'Fire Arrow', desc: '附加火屬性穿刺傷害' },
        { id: 'arcane_shot', name: '奧術射擊', en: 'Arcane Shot', desc: '蘊含魔法威力的箭矢' },
        { id: 'concentration', name: '心神凝聚', en: 'Improve Concentration', desc: '提升命中、敏捷與攻擊' },
        { id: 'retreat', name: '撤退', en: 'Retirada', desc: '戰略後退拉開距離' }
      ]
    },
    acolyte: {
      name: '服事 (Acolyte)',
      icon: '✝️',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'heal', name: '治癒術', en: 'Heal', desc: '為自身或隊友回復生命值' },
        { id: 'holy_light', name: '神聖之光', en: 'Holy Light', desc: '聖屬性單體光芒打擊' },
        { id: 'blessing', name: '天使之賜福', en: 'Blessing', desc: '全面提升力量、敏捷與智力' },
        { id: 'holy_smite', name: '神聖重擊', en: 'Holy Smite', desc: '聖屬性範圍神罰' },
        { id: 'ruwach', name: '光獵', en: 'Ruwach', desc: '召喚聖光顯形並傷害周圍隱匿敵人' },
        { id: 'decrease_agi', name: '緩速術', en: 'Decrease AGI', desc: '大幅降低怪物移動速度' },
        { id: 'signum_crucis', name: '天使之光', en: 'Signum Crucis', desc: '削弱不死與惡魔系防禦' },
        { id: 'aqua_benedicta', name: '天使之淚', en: 'Aqua Benedicta', desc: '灑下聖水形成神聖水窪持續淨化治療 (原製造聖水)' }
      ]
    },
    thief: {
      name: '盜賊 (Thief)',
      icon: '🗡️',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'envenom', name: '施毒', en: 'Envenom', desc: '攻擊附加致命毒素' },
        { id: 'sand_attack', name: '噴砂', en: 'Sand Attack', desc: '使面前敵人失明與受創' },
        { id: 'fan_of_knives', name: '飛刀扇', en: 'Fan of Knives', desc: '向四周投擲大量短刀' },
        { id: 'poison_bomb', name: '毒藥瓶', en: 'Poison Bomb', desc: '引爆大範圍劇毒煙霧' },
        { id: 'shadowstep', name: '影步', en: 'Shadowstep', desc: '迅速穿梭於陰影中 (暗影步)' },
        { id: 'caltrops', name: '撒菱', en: 'Caltrops', desc: '地面散佈刺菱刺傷踏過敵人' },
        { id: 'stone_fling', name: '投擲石頭', en: 'Throw Stone', desc: '擊暈目標' },
        { id: 'hiding', name: '隱匿', en: 'Hiding', desc: '藏身地下躲避攻擊' }
      ]
    },
    merchant: {
      name: '商人 (Merchant)',
      icon: '💰',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'mammonite', name: '金錢攻擊', en: 'Mammonite', desc: '消耗金幣造成極高傷害' },
        { id: 'cart_revolution', name: '手推車攻擊', en: 'Cart Revolution', desc: '揮舞手推車擊飛周圍魔物' },
        { id: 'cart_rush', name: '手推車衝撞', en: 'Cart Rush', desc: '推車急速向前衝撞突圍' },
        { id: 'zeny_rain', name: '金幣雨', en: 'Zeny Rain', desc: '天上灑落金幣轟炸全場' },
        { id: 'crazy_uproar', name: '大聲吶喊', en: 'Crazy Uproar', desc: '咆哮提升自身力量' },
        { id: 'vending', name: '露天商店', en: 'Discount', desc: '開啟寶箱金幣花費打折' },
        { id: 'enlarge_weight', name: '負重量上升', en: 'Enlarge Weight Limit', desc: '提升道具攜帶與效益' }
      ]
    },
    taekwon: {
      name: '跆拳少年 (Taekwon)',
      icon: '🥋',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'tornado_kick', name: '旋風踢', en: 'Tornado Kick', desc: '旋轉踢擊周圍所有敵人' },
        { id: 'heel_drop', name: '下踢', en: 'Heel Drop', desc: '強力下踩擊碎地面' },
        { id: 'roundhouse', name: '轉身踢', en: 'Roundhouse', desc: '大迴旋擊退面前魔物' },
        { id: 'counter_kick', name: '還擊踢', en: 'Counter Kick', desc: '受擊後必定爆擊反擊' },
        { id: 'sprint', name: '跑步', en: 'Sprint', desc: '直線急速衝刺突進' }
      ]
    },
    ninja: {
      name: '忍者 (Ninja)',
      icon: '🥷',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'shuriken', name: '投擲手裡劍', en: 'Throw Shuriken', desc: '高速飛鏢連續投擲' },
        { id: 'kunai', name: '投擲苦無', en: 'Throw Kunai', desc: '投擲帶有屬性的苦無' },
        { id: 'huuma', name: '投擲風魔手裡劍', en: 'Throw Huuma Shuriken', desc: '巨大十字手裡劍貫穿直線' },
        { id: 'flaming_petals', name: '火炎花', en: 'Flaming Petals', desc: '召喚火蓮花爆發灼燒' },
        { id: 'lightning_strike', name: '雷擊', en: 'Lightning Strike', desc: '引導閃電落雷劈殺' }
      ]
    },
    gunslinger: {
      name: '神槍手 (Gunslinger)',
      icon: '🔫',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'triple_action', name: '三連射', en: 'Triple Action', desc: '極速連開三槍' },
        { id: 'rapid_shower', name: '急速射擊', en: 'Rapid Shower', desc: '雙槍暴風雨般密集掃射' },
        { id: 'spread_attack', name: '散彈射擊', en: 'Spread Attack', desc: '扇形範圍大面積散彈' },
        { id: 'desperado', name: '亡命之徒', en: 'Desperado', desc: '瘋狂向周圍無死角盲射' },
        { id: 'ground_drift', name: '地面飄移', en: 'Ground Drift', desc: '在地面設置連環地雷' },
        { id: 'tracking', name: '追蹤射擊', en: 'Tracking', desc: '精準鎖定狙擊致命弱點' }
      ]
    },

    // ==========================================
    // ⚔️ 二轉進階職業資料庫 (官方圖書館完整收錄)
    // ==========================================
    knight: {
      name: '騎士 (Knight)',
      icon: '🐎',
      base: 'swordsman',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'brandish_spear', name: '騎乘攻擊', en: 'Brandish Spear', desc: '長矛旋轉揮擊橫掃大範圍敵人' },
        { id: 'charge_attack', name: '衝鋒攻擊', en: 'Charge Attack', desc: '向遠方敵人疾速衝撞造成強烈衝擊' },
        { id: 'pierce', name: '連刺攻擊', en: 'Pierce', desc: '對目標進行高速連續刺擊' },
        { id: 'spear_boomerang', name: '投擲長矛攻擊', en: 'Spear Boomerang', desc: '擲出長矛後飛回，重創路徑敵人' },
        { id: 'auto_counter', name: '反擊', en: 'Counter Attack', desc: '格擋敵方攻擊並施予致命反擊' },
        { id: 'bowling_bash', name: '怪物互擊', en: 'Bowling Bash', desc: '將怪物重擊互撞引發連鎖骨牌傷害' }
      ]
    },
    crusader: {
      name: '十字軍 (Crusader)',
      icon: '🛡️',
      base: 'swordsman',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'spear_quicken', name: '長矛加速術', en: 'Spear Quicken', desc: '極限提升長矛攻擊速度與急速' },
        { id: 'shield_charge', name: '盾擊', en: 'Shield Charge', desc: '用盾牌猛擊目標並擊退暈眩' },
        { id: 'holy_cross', name: '聖十字攻擊', en: 'Holy Cross', desc: '以神聖雙重十字斬擊目標' },
        { id: 'grand_cross', name: '聖錘 十字星', en: 'Grand Cross', desc: '在大範圍召喚巨型十字神聖審判光柱' },
        { id: 'shield_boomerang', name: '迴旋盾擊', en: 'Shield Boomerang', desc: '將盾牌如迴力鏢般拋擲打擊敵人' },
        { id: 'auto_guard', name: '自動防禦', en: 'Auto Guard', desc: '機率完全格擋受到的物理傷害' }
      ]
    },
    wizard: {
      name: '巫師 (Wizard)',
      icon: '🧙‍♂️',
      base: 'mage',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'meteor_storm', name: '隕石術', en: 'Meteor Storm', desc: '召喚毀天滅地的巨型天降隕石雨' },
        { id: 'fire_pillar', name: '火柱攻擊', en: 'Fire Pillar', desc: '在地面設下連鎖火柱陷阱' },
        { id: 'frost_nova', name: '霜凍之術', en: 'Frost Nova', desc: '以自身為中心爆發寒冰環冰凍周圍' },
        { id: 'storm_gust', name: '暴風雪', en: 'Storm Gust', desc: '極大範圍極寒風暴連續冰凍與擊退' },
        { id: 'jupitel_thunder', name: '雷鳴術', en: 'Jupitel Thunder', desc: '發射強勁連擊雷球重擊並大幅擊退' },
        { id: 'lord_of_vermilion', name: '怒雷強擊', en: 'Lord of Vermilion', desc: '召喚整片天際的神聖雷網持續狂轟' }
      ]
    },
    sage: {
      name: '賢者 (Sage)',
      icon: '📖',
      base: 'mage',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'volcano', name: '火元素領域', en: 'Volcano', desc: '鋪設熾熱領域強化火屬性傷害與攻擊力' },
        { id: 'deluge', name: '水元素領域', en: 'Deluge', desc: '鋪設水流領域強化水屬性傷害與最大生命' },
        { id: 'earth_spike', name: '地震術', en: 'Earth Spike', desc: '自地面突刺地刺貫穿目標' },
        { id: 'heavens_drive', name: '崩裂術', en: "Heaven's Drive", desc: '在大範圍地面引發連續地殼震裂' },
        { id: 'hindsight', name: '自動念咒', en: 'Hindsight', desc: '普通攻擊時機率自動觸發施放魔法箭' },
        { id: 'abracadabra', name: '隨機技能', en: 'Abracadabra', desc: '不可預測的奇跡咒語隨機施展強大魔法' }
      ]
    },
    hunter: {
      name: '獵人 (Hunter)',
      icon: '🦅',
      base: 'archer',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'blitz_beat', name: '閃電衝擊', en: 'Blitz Beat', desc: '指揮獵鷹自高空高速俯衝穿刺敵人' },
        { id: 'detecting', name: '獵鷹尋敵', en: 'Detecting', desc: '派出獵鷹偵測周圍隱匿敵人與弱點' },
        { id: 'claymore_trap', name: '爆散陷阱', en: 'Claymore Trap', desc: '設置大威力地雷陷阱引發猛烈火屬爆炸' },
        { id: 'sandman', name: '睡魔陷阱', en: 'Sandman', desc: '設置睡眠陷阱使踩中的怪物群陷入沉睡' },
        { id: 'beast_strafing', name: '動物猛擊', en: 'Beast Strafing', desc: '對野獸與各類怪物施展極限二連貫穿射擊' },
        { id: 'phantasmic_arrow', name: '幻影箭', en: 'Phantasmic Arrow', desc: '射出難以捉摸的念屬性幻影魔箭擊退目標' }
      ]
    },
    bard: {
      name: '吟遊詩人/舞孃 (Bard/Dancer)',
      icon: '🎵',
      base: 'archer',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'arrow_vulcan', name: '奧義箭亂舞', en: 'Arrow Vulcan', desc: '配合旋律瞬間暴射極大量致命箭雨' },
        { id: 'dissonance', name: '不諧和音', en: 'Dissonance', desc: '彈奏不諧和音波持續傷害周圍敵群' },
        { id: 'lullaby', name: '搖籃曲', en: 'Lullaby', desc: '演奏安詳旋律使周遭大批魔物沉睡' },
        { id: 'lokis_veil', name: '洛奇的悲鳴', en: "Loki's Veil", desc: '封印區域內所有怪物的特殊技能與命中' },
        { id: 'drum_battlefield', name: '戰鼓震天', en: 'A Drum on the Battlefield', desc: '激昂戰鼓大幅提升自身與隊友的攻擊力與防禦' },
        { id: 'siegfried', name: '不死神齊格弗里德', en: 'Invulnerable Siegfried', desc: '傳奇之歌全面提升全隊屬性抗性與免傷' }
      ]
    },
    priest: {
      name: '祭司 (Priest)',
      icon: '✨',
      base: 'acolyte',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'sanctuary', name: '光耀之堂', en: 'Sanctuary', desc: '地面設立神聖領域，持續治療友軍並重創不死/惡魔系' },
        { id: 'safety_wall', name: '暗之障壁', en: 'Safety Wall', desc: '生成光之壁障，完全抵擋即將承受的數次近戰攻擊' },
        { id: 'benedictio', name: '聖母之祈福', en: 'Benedictio', desc: '凝聚神聖光華祝福武器與攻擊，大幅提升神聖傷害' },
        { id: 'magnus_exorcismus', name: '十字驅魔攻擊', en: 'Magnus Exorcismus', desc: '在大範圍地面降下聖潔十字神罰，對魔物狂轟濫炸' },
        { id: 'impositio', name: '神威祈福', en: 'Impositio Manus', desc: '賦予神聖威能，大幅提升全隊 ATK 與命中' },
        { id: 'magnificat', name: '聖母之頌歌', en: 'Magnificat', desc: '吟唱聖母讚歌，倍增全隊自然生命與魔力回復' }
      ]
    },
    monk: {
      name: '武僧 (Monk)',
      icon: '🥋',
      base: 'acolyte',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'call_spirits', name: '蓄氣', en: 'Call Spirits', desc: '凝聚精神召喚氣彈環繞護身' },
        { id: 'finger_offensive', name: '彈指神通', en: 'Finger Offensive', desc: '將身上氣彈連續激射轟向遠方目標' },
        { id: 'chain_combo', name: '連環全身掌', en: 'Chain Combo', desc: '六合拳後的極速四連猛烈掌擊' },
        { id: 'combo_finish', name: '猛龍誇強', en: 'Combo Finish', desc: '連擊終結技，將氣勁全部轟入敵人引發擊飛' },
        { id: 'fury', name: '爆氣', en: 'Fury', desc: '釋放體內全部潛能，大幅提升暴擊率與物理攻擊' },
        { id: 'asura_strike', name: '阿修羅霸凰拳', en: 'Asura Strike', desc: '終極一拳，消耗全部氣彈與 SP 打出毀滅性無屬性一擊' }
      ]
    },
    assassin: {
      name: '刺客 (Assassin)',
      icon: '🗡️',
      base: 'thief',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'sonic_blow', name: '音速投擲', en: 'Sonic Blow', desc: '以超越音速的雙手拳刃八連擊重創並暈眩目標' },
        { id: 'grimtooth', name: '無影之牙', en: 'Grimtooth', desc: '自地底彈射出銳利牙刺穿透一直線上的敵人' },
        { id: 'enchant_poison', name: '塗毒', en: 'Enchant Poison', desc: '為武器塗抹致命劇毒，攻擊附加毒屬性傷害' },
        { id: 'venom_dust', name: '病毒散撥', en: 'Venom Dust', desc: '在地面灑下大片毒粉，讓踩過的所有魔物劇烈中毒' },
        { id: 'cloaking', name: '偽裝', en: 'Cloaking', desc: '融入周遭環境進入匿蹤潛行狀態大幅提升迴避' },
        { id: 'venom_knife', name: '毒刃', en: 'Venom Knife', desc: '投擲淬毒飛刀進行精準遠程刺殺' }
      ]
    },
    rogue: {
      name: '流氓 (Rogue)',
      icon: '🎭',
      base: 'thief',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'back_stab', name: '背刺', en: 'Back Stab', desc: '瞬間繞至敵人背後施予致命暴擊背刺' },
        { id: 'raid', name: '潛擊', en: 'Raid', desc: '從潛匿中驟然現身突襲四周所有敵人造成混亂' },
        { id: 'divest_weapon', name: '卸除武器', en: 'Divest Weapon', desc: '強制卸除敵方武裝，大幅削弱其攻擊力' },
        { id: 'intimidate', name: '脅持', en: 'Intimidate', desc: '猛烈打擊並連同目標隨機瞬移，使其喪失戰意' },
        { id: 'steal_coin', name: '偷錢', en: 'Steal Coin', desc: '在攻擊時順手牽羊搜刮目標身上的額外 Zeny' },
        { id: 'graffiti', name: '塗鴉', en: 'Graffiti', desc: '在地面留下混亂塗鴉妨礙並嘲弄接近的魔物' }
      ]
    },
    blacksmith: {
      name: '鐵匠 (Blacksmith)',
      icon: '🔨',
      base: 'merchant',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'axe_tornado', name: '旋風斧', en: 'Axe Tornado', desc: '旋轉揮舞巨大戰斧形成狂暴風暴削碎周圍敵人' },
        { id: 'axe_boomerang', name: '回力斧', en: 'Axe Boomerang', desc: '將巨斧如迴力鏢飛擲破空擊退遠程目標' },
        { id: 'weapon_perfection', name: '無視體型攻擊', en: 'Weapon Perfection', desc: '武器精準度極致提升，對小中大型魔物皆造成 100% 滿額傷害' },
        { id: 'rush_quake', name: '衝擊震地', en: 'Rush Quake', desc: '鐵鎚重擊地面產生地震衝擊波擊暈四周群怪' },
        { id: 'greed', name: '貪婪', en: 'Greed', desc: '瞬間將自身周圍所有掉落物品與戰利品全部吸入背包' },
        { id: 'ore_discovery', name: '尋找礦石', en: 'Ore Discovery', desc: '擊殺魔物時額外挖掘出稀有精煉礦石' }
      ]
    },
    alchemist: {
      name: '鍊金術師 (Alchemist)',
      icon: '🧪',
      base: 'merchant',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'acid_terror', name: '強酸攻擊', en: 'Acid Terror', desc: '投擲強酸腐蝕瓶重創目標並機率融毀防具' },
        { id: 'demonstration', name: '火煙瓶投擲', en: 'Demonstration', desc: '砸出火煙瓶在地面燃起持續燃燒的熊熊烈火' },
        { id: 'call_homunculus', name: '生命體召喚', en: 'Call Homunculus', desc: '召喚專屬人工生命體並肩作戰' },
        { id: 'summon_flora', name: '生物調撥', en: 'Summon Flora', desc: '在地面播種食人花自主攻擊周圍魔物' },
        { id: 'potion_pitcher', name: '藥水投擲', en: 'Potion Pitcher', desc: '快速投擲回復藥水為自身或隊友即時恢復 HP' },
        { id: 'chemical_protection', name: '化學保護', en: 'Chemical Protection', desc: '為全身裝備施加化學塗層，完全免疫裝備損壞與脫除' }
      ]
    },
    star_gladiator: {
      name: '拳聖 (Star Gladiator)',
      icon: '☀️',
      base: 'taekwon',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'warmth_sun', name: '太陽的溫暖', en: 'Warmth of the Sun', desc: '周身環繞熾熱太陽屏障，持續灼燒並擊退貼身敵人' },
        { id: 'solar_burst', name: '太陽爆炸', en: 'Solar Burst', desc: '引爆耀眼太陽之力造成大範圍火屬毀滅打擊' },
        { id: 'full_moon_kick', name: '滿月腳', en: 'Full Moon Kick', desc: '如滿月般圓弧飛踢橫掃周身所有魔物' },
        { id: 'new_moon_kick', name: '朔月腳', en: 'New Moon Kick', desc: '自空中下墜踢擊引發衝擊波波及周圍' },
        { id: 'falling_star', name: '流星殞落', en: 'Falling Star', desc: '召喚璀璨流星自天際墜落轟炸敵陣' },
        { id: 'union', name: '融合', en: 'Union', desc: '日月星三大天體力量融合，攻擊無視防禦且飛天浮空' }
      ]
    },
    soul_linker: {
      name: '悟靈士 (Soul Linker)',
      icon: '👻',
      base: 'taekwon',
      skills: [
        BASIC_ATTACK_SKILL,
        { id: 'esma', name: '艾斯麻', en: 'Esma', desc: '凝聚念動靈魂彈重創目標並附加免傷' },
        { id: 'estin', name: '艾斯提', en: 'Estin', desc: '小型魔法衝擊推開敵人並造成風屬傷害' },
        { id: 'estun', name: '艾斯敦', en: 'Estun', desc: '中型衝擊波重擊目標並造成短暫暈眩' },
        { id: 'kaizel', name: '凱易哲', en: 'Kaizel', desc: '靈魂復活守護，致死時立即滿血原地復活' },
        { id: 'kaahi', name: '凱阿希', en: 'Kaahi', desc: '每次承受傷害時消耗 SP 自動大量回復 HP' },
        { id: 'kaupe', name: '凱誣僕', en: 'Kaupe', desc: '靈魂庇護，以 100% 機率完全閃避下一次受到的致命打擊' }
      ]
    }
  };

  // ==========================================
  // 2. 伺服器環境與關卡配置清單 (Server Adapter & Stages Config)
  // 自動偵測: 國際原版 (ro-survivors.com) vs 台版 HANS / 傑瑞版 (ro.hans-webgametw.com / ycwin168.com)
  // ==========================================
  const IS_HANS_SERVER = window.location.hostname.includes('hans') || window.location.hostname.includes('webgametw') || window.location.hostname.includes('ycwin168');

  const OFFICIAL_STAGES_CONFIG = [
    { id: 'auto', name: '🔄 自動 (預設最新關卡)', en: '🔄 Auto (Latest Unlocked)', index: -1 },
    { id: 'prontera', name: '1. 普隆德拉原野 (Lv 1–8)', en: '1. Prontera Fields (Lv 1–8)', index: 0 },
    { id: 'sewer', name: '2. 普隆德拉下水道 (Lv 9–12)', en: '2. Prontera Culvert (Lv 9–12)', index: 1 },
    { id: 'sunken', name: '3. 沉船 (Lv 13–15)', en: '3. Sunken Ship (Lv 13–15)', index: 2 },
    { id: 'byalan', name: '4. 柏亞蘭島 (Lv 16–20)', en: '4. Byalan Island (Lv 16–20)', index: 3 },
    { id: 'payon', name: '5. 斐揚森林 (Lv 21–25)', en: '5. Payon Forest (Lv 21–25)', index: 4 },
    { id: 'payon_cave', name: '6. 斐揚洞穴 (Lv 26–30)', en: '6. Payon Cave (Lv 26–30)', index: 5 },
    { id: 'prt_castle', name: '7. 普隆德拉城 (Lv 31–35)', en: '7. Prontera Castle (Lv 31–35)', index: 6 },
    { id: 'geffen', name: '8. 吉芬原野 (Lv 31–34)', en: '8. Geffen Fields (Lv 31–34)', index: 7 },
    { id: 'goblin_camp', name: '9. 哥布靈營地 (Lv 34–37)', en: '9. Goblin Camp (Lv 34–37)', index: 8 },
    { id: 'goblin_throne', name: '10. 哥布靈王座 (Lv 37–40)', en: '10. Goblin Throne (Lv 37–40)', index: 9 },
    { id: 'pyramid', name: '11. 夢羅克金字塔 (Lv 41–50)', en: '11. Morroc Pyramid (Lv 41–50)', index: 10 },
    { id: 'louyang', name: '🏮 洛陽 燈籠節活動 (Lv 26–30)', en: '🏮 Louyang Lantern Festival', index: -1 }
  ];

  const HANS_STAGES_CONFIG = [
    { id: 'auto', name: '🔄 自動 (預設最新關卡)', en: '🔄 Auto (Latest Unlocked)', index: -1, chapter: 0 },
    { id: 'prontera', name: '1. 普隆德拉原野 (Lv 1–8)', en: '1. Prontera Fields (Lv 1–8)', index: 0, chapter: 1 },
    { id: 'sewer', name: '2. 普隆德拉地下水道 (Lv 9–12)', en: '2. Prontera Culvert (Lv 9–12)', index: 1, chapter: 1 },
    { id: 'sunken', name: '3. 失事輪 (Lv 13–15)', en: '3. Sunken Ship (Lv 13–15)', index: 2, chapter: 1 },
    { id: 'byalan', name: '4. 柏伊亞嵐島 (Lv 16–20)', en: '4. Byalan Island (Lv 16–20)', index: 3, chapter: 1 },
    { id: 'payon', name: '5. 斐揚森林 (Lv 21–25)', en: '5. Payon Forest (Lv 21–25)', index: 4, chapter: 1 },
    { id: 'payon_cave', name: '6. 斐揚洞穴 (Lv 26–30)', en: '6. Payon Cave (Lv 26–30)', index: 5, chapter: 1 },
    { id: 'prt_castle', name: '7. 普隆德拉城 (Lv 31–35)', en: '7. Prontera Castle (Lv 31–35)', index: 6, chapter: 1 },
    { id: 'orcs', name: '8. 獸人村 (Lv 31–40)', en: '8. Orc Village (Lv 31–40)', index: 7, chapter: 1 },
    { id: 'pyramid', name: '9. 夢羅克金字塔 (Lv 41–50)', en: '9. Morroc Pyramid (Lv 41–50)', index: 8, chapter: 1 },
    { id: 'maze', name: '10. 迷宮森林 (Lv 51–60)', en: '10. Labyrinth Forest (Lv 51–60)', index: 9, chapter: 1 },
    { id: 'xmas', name: '11. 聖誕節 (Lv 61–65)', en: '11. Lutie Christmas (Lv 61–65)', index: 10, chapter: 1 },
    { id: 'louyang', name: '12. 元宵燈會 (Lv 61–70)', en: '12. Louyang Lanterns (Lv 61–70)', index: 11, chapter: 1 },
    { id: 'c2_gef', name: '13. 吉芬地下迷宮 (Lv 71–76)', en: '13. Geffen Dungeon (Lv 71–76)', index: 12, chapter: 2 },
    { id: 'c2_clock', name: '14. 時計塔地下 (Lv 77–82)', en: '14. Clock Tower B1 (Lv 77–82)', index: 13, chapter: 2 },
    { id: 'c2_abyss', name: '15. 深淵之湖 (Lv 83–88)', en: '15. Abyss Lake (Lv 83–88)', index: 14, chapter: 2 },
    { id: 'c2_glast', name: '16. 克雷斯特漢姆修道院 (Lv 89–94)', en: '16. Glast Heim Abbey (Lv 89–94)', index: 15, chapter: 2 },
    { id: 'c2_nif', name: '17. 尼芙菲姆原野 (Lv 95–99)', en: '17. Niflheim Fields (Lv 95–99)', index: 16, chapter: 2 },
    { id: 'c3_amatsu', name: '18. 天津・百鬼夜行祭 (Lv 95–99)', en: '18. Amatsu Night Parade (Lv 95–99)', index: 17, chapter: 3 },
    { id: 'c3_geffenia', name: '19. 吉芬尼亞・魔界假面舞會 (Lv 95–99)', en: '19. Geffenia Masquerade (Lv 95–99)', index: 18, chapter: 3 },
    { id: 'c3_thor', name: '20. 托爾火山・跨年煙火祭 (Lv 95–99)', en: '20. Thor Volcano Fireworks (Lv 95–99)', index: 19, chapter: 3 },
    { id: 'c3_thanatos', name: '21. 達納托斯之塔・中元鬼門祭 (Lv 95–99)', en: '21. Thanatos Ghost Festival (Lv 95–99)', index: 20, chapter: 3 },
    { id: 'c4_juperos', name: '22. 朱諾遺跡・過載核心 (Lv 96–99)', en: '22. Juperos Overload Core (Lv 96–99)', index: 21, chapter: 4 },
    { id: 'c4_kiel', name: '23. 齊爾的機械工廠 (Lv 96–99)', en: '23. Kiel Robot Factory (Lv 96–99)', index: 22, chapter: 4 },
    { id: 'c4_bio', name: '24. 生體工學研究所 (Lv 96–99)', en: '24. Biolab (Lv 96–99)', index: 23, chapter: 4 },
    { id: 'c4_bio_deep', name: '25. 生體工學研究所・最深處 (Lv 96–99)', en: '25. Biolab Depths (Lv 96–99)', index: 24, chapter: 4 }
  ];

  const STAGES_CONFIG = IS_HANS_SERVER ? HANS_STAGES_CONFIG : OFFICIAL_STAGES_CONFIG;

  const RARITY_NAMES = ['普通', '優良', '稀有', '史詩', '傳說'];
  const RARITY_SCORES = [0, 100, 300, 600, 1200];

  // ==========================================
  // 3. 設定與儲存庫 (Configuration & Storage)
  // ==========================================
  const STORAGE_KEY = 'ro_survivors_helper_v17';

  const defaultConfig = {
    lang: 'zh',               // 介面語言: 'zh' (繁體中文, 預設), 'en' (English)
    enabled: false,           // 總開關 (預設關閉，由玩家手動點擊啟動)
    autoEnterMap: true,       // 自動進入怪獸地圖
    partyEnabled: false,      // 👥 組隊功能總開關 (求穩整合版)
    autoAcceptPartyCheck: false, // 🤝 組隊自動同意出發 (相容性保留)
    autoReParty: false,          // 👥 場次結束自動退隊並重新組隊 (相容性保留)
    partyRole: 'leader',         // 組隊定位: 'leader' (隊長: 自動邀請勾選好友), 'member' (隊員: 待命自動同意入隊與出發)
    partyInviteFriends: [],      // 👥 隊長模式下目標自動組隊的好友名單 (字串陣列)
    autoSelectLobby: true,    // 自動隨機選擇大廳 (避開額滿大廳)
    autoFestival: false,      // 🏮 優先循環燈籠節活動 (洛陽刷扭蛋)
    autoFestivalGacha: true,  // 🎰 燈籠節活動視窗自動轉扭蛋 (優先 x9，沒有則單抽)
    festivalGachaSkipAnim: true, // ⚡ 燈籠節扭蛋跳過動畫 (秒開秒關)
    targetStage: 'auto',      // 目標關卡 ID ('auto', 'prontera', 'payon_cave', 'louyang', 等)
    targetChapter: 0,         // 🎯 目標章節 (0: 維持當前/自動, 1: 第一章, 2: 第二章, 99: 副本)
    targetLap: -1,            // 🔄 目標周目 (-1: 🚀 自動挑戰最新已解鎖周目, 0: 維持當前不切換, 1~N: 指定固定周目)
    autoFocus: true,          // 自動專注 (Focus ×3 出現率) 核心優先技能
    focusKeywords: '狂擊, 怒爆, Bash, Magnum Break', // 🎯 指定專注技能名單
    autoBanish: true,         // 自動放逐 (Banish) 非優先/不需要技能
    banishOnlyWhenSlotsFull: true, // 🔒 技能槽滿 (4格) 後才放逐 (三導管/純粹流派必備：未滿槽前暫緩放逐節省點數)
    autoRerollCards: true,    // 🎲 無專注卡片時智慧重刷 (優先單張重刷，單張用完則重刷全部)
    autoRerollAllAfterSingle: true, // 🎲 單張重刷用完仍無專注技能時，使用『重刷全部』
    autoRerollDeck: false,    // 🎲 畫面上無專注技能時優先整副重抽 (相容性保留)
    banishProtectedKeywords: '治癒, 快速恢復, 霸體, 心神凝聚, 隱匿, 幸運, 體質, 力量, 敏捷, 智力, HP, ATK, ASPD', // 🛡️ 放逐保護名單 (選擇絕對不放逐誰)
    banishKeywords: '挑釁, 噴沙, 撒菱, 投擲石頭, 製造聖水, 跑步', // 🚫 優先放逐黑名單 (見到必放逐)
    jobSettings: JSON.parse(JSON.stringify(DEFAULT_JOB_SETTINGS)), // 各職業專屬技能配置
    skillsConfigured: false,  // 是否已手動開啟並確認過技能配置彈窗
    itemSettings: {
      focus: ['p_discovery', 'p_greed', 'e_surprise', 'b_plenty', 'g_bulwark'], // 🎒 打寶專注核心名單 (尋寶藥水、貪婪藥水、驚奇秘藥、豐饒祝福、堅壁之神/護甲神祇)
      banish: [] // 🚫 關卡道具放逐名單
    },
    itemsConfigured: false,   // 是否已手動開啟並確認過道具配置彈窗
    neverReplaceDeity: true,  // 🚫 不要替換神祇 (已有神祇時不再更換，防止原有神祇如貪欲之神被覆蓋)
    autoMovement: true,       // 🏃 戰鬥自動走位 (預設開啟，智慧拾取寶箱、磁鐵、卡片、裝備、肉塊與經驗)
    movementMode: 'smart_loot', // 走位模式: 'smart_loot' (智慧拾荒撿寶), 'orbital' (圓周風箏拉打), 'stationary_defense' (定點防守求生)
    kitingRadius: 800,        // 🌀 風箏走位半徑 (像素，推薦 400~800)
    bossKitingRadius: 220,    // 👑 首領戰鬥環繞風箏距離 (像素，推薦 180~280，保持在首領附近安全輸出)
    preferredAffixes: ['targets', 'cooldown', 'damage'], // ✨ 技能升級詞綴偏好優先名單 (+目標, 冷卻縮減, 傷害提升 等)
    skillDeitySettings: {}, // 👑 國際版專屬：各職業核心技能神祇 (Skill Deity) 偏好順位名單
    autoPickCard: true,       // 自動升級選卡
    stealthCardPicker: false, // 🥷 隱藏選卡介面 (背景自動選擇技能/道具)
    autoResume: false,        // 自動解除暫停 (切分頁/ESC 自動繼續，預設關閉)
    backgroundMode: false,    // 🔄 允許縮小視窗與切換分頁 (背景持續運行 60 FPS，預設關閉)
    autoLogin: true,          // 🔑 自動登入與選角色 (維修/斷線/重新整理自動進入遊戲大廳並恢復掛機，預設開啟)
    resumeOnReload: true,     // 🔄 重整/斷線後自動恢復掛機 (若重整前為啟動中，登入後自動繼續掛機)
    charSlot: 1,              // 👤 目標角色編號 (1~15，左上為1往右為2，換行接續)
    autoReloadOnLobbyIdle: false, // 🔄 卡在大廳 4 分鐘無動作自動重整網頁 (預設關閉，開啟需確認排隊風險)
    autoRestart: true,        // 結算畫面自動重開
    autoLootRoll: true,       // 🎁 自動組隊結算分寶 (Auto Loot Roll)
    lootRollMode: 'greed_need_legendary', // 分寶策略: 'greed_need_legendary'(傳奇Need其餘Greed), 'all_greed'(全部Greed), 'all_pass'(全部放棄)
    prioritizeDeity: true,    // 優先選擇神祇 (Deity)
    prioritizeRarity: true,   // 級別最高優先 (傳說>史詩>稀有>優良>普通)
    selectedJob: 'swordsman', // 當前選擇職業
    cardStrategy: 'rarity_first', // 選卡策略: 'rarity_first', 'keyword', 'priority', 'first'
    cardKeywords: '狂擊, 怒爆, 治癒, 火球, 火箭, 暴擊, 攻擊, 攻速, 力量, 敏捷, 體質, 幸運, 智力, Heal, Fire, Magnum, Bash, HP, ATK, ASPD, Critical',
    pickDelayMs: 1450,        // 選卡基礎延遲（毫秒，防反作弊推薦 ≥1300ms）
    targetStageIndex: -1,     // 相容舊版
    levelUpMode: 'instant',   // 升級方式: 'instant'(立即升級), 'accumulate'(累積升級)
    autoOpenBank: true,       // 累積模式下是否自動點擊開啟批次選卡 (按 B)
    bankTriggerMode: 'immediate', // 累積批次開啟排程: 'immediate'(即時), 'interval_30'(每30秒), 'interval_60'(每60秒)
    departureMode: 'normal',   // 🎮 關卡模式 (國際版: 'normal' 正常 data-easy="0" / 'easy' 簡單 data-easy="1")
    departureSpeed: 3,         // ⚡ 出發倍速 (國際版: 1/2/3 data-speed="1/2/3"；台版專屬戰鬥 2x)
    auto2xSpeed: true,        // ⚡ 單人進場自動開啟最高倍速 (台版 2x / 國際版 3x，預設開啟)
    // ⚙️ 官方原生自動輔助功能 (Native Automations)
    nativeAutoSkill: false,    // 國際版原生：自動技能 (按 pk-bar 自動技能)
    nativeAutoChest: false,    // 國際版原生：自動寶箱 (按 pk-bar 自動寶箱)
    hansAutoPick: false,       // 台版 HANS 原生：我很強，自動選 (#fp-auto / #fp-check-auto)
    hansFastFlip: false,       // 台版 HANS 原生：翻牌特效關閉 (#fp-fast / #fp-check)
    hansSaveCards: false,      // 台版 HANS 原生：保存升級選卡 (#sv-check)
    hansSaveChests: false,     // 台版 HANS 原生：保存寶箱 (#sv-check-ch)
    hansCompactDrop: false,    // 台版 HANS 原生：精簡掉落顯示 (#lu-p-compact)
    hansHideGround: false,     // 台版 HANS 原生：隱藏地上掉落物 (#lu-p-hide)
    customDiffEnabled: false, // 是否自訂關卡難度 (出發確認時自動同步)
    difficulty: {
      count: 1.0,             // 敵人數量 (國際版 1.0~3.5 / 台版 HANS 1.0~20.0 即 100%~2000%)
      damage: 1.0,            // 敵人傷害 (國際版 1.0~1.75 / 台版 HANS 1.0~20.0 即 100%~2000%)
      hp: 1.0,                // 敵人生命 (國際版 1.0~2.5 / 台版 HANS 1.0~20.0 即 100%~2000%)
      speed: 1.0,             // 敵人速度 (國際版 1.0~1.75 / 台版 HANS 1.0~20.0 即 100%~2000%)
      events: 1.0,            // 事件數量 (國際版 1.0~2.5 / 台版 HANS 1.0~20.0 即 100%~2000%)
      tier: 1,                // 刷關等級 1~20 (台版 HANS 專屬，國際版無此欄)
      bossUp: false,          // 👑 更強的首領 (國際版 T3 進階詞綴)
      revenge: false,         // 💀 復仇 (國際版 T3 進階詞綴)
      totem: false,           // 🗿 薩滿圖騰 (國際版 T3 進階詞綴)
      caster: false           // 🔮 薩滿施法者 (國際版 T3 進階詞綴)
    },
    // [AutoSell 改版新增] 自動賣裝備設定
    autoSellEnabled: false,   // 🛒 自動賣裝備總開關 (預設關閉)
    autoSellNpc: '礦石商人',   // 🛒 賣裝備 NPC ('礦石商人' / '裝備商人')
    autoSellMaxTierExclusive: 8, // 🛒 賣 Tier < 此值 (預設 8，即 T8 以下)
    autoSellQualities: { '普通': true, '優良': true, '稀有': true, '史詩': true, '傳說': true }, // 🛒 品質多選
    autoSellDryRun: true,     // 🛒 Dry-run 只標記統計不販賣 (預設開)
    autoSellProtectRefined: false, // 🛒 保護已精煉/升星裝備 (預設關)
    autoSellProtectCarded: true,   // 🛒 保護已插卡裝備 (預設開，啟發式判斷)
    autoSellTrigger: 'manual',     // 🛒 觸發方式 ('manual' 手動 / 'auto' 每場結算回城自動)
    minimized: false,         // 控制台最小化
    stats: {
      runsStarted: 0,
      victories: 0,
      deaths: 0,
      aborted: 0,
      cardsPicked: 0,
      restarts: 0,
      resumes: 0,
      lobbiesPicked: 0,
      festivalsEntered: 0,
      focusedSkills: 0,
      banishedSkills: 0
    }
  };

  function loadConfig() {
    try {
      let saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) saved = localStorage.getItem('ro_survivors_helper_v16');
      if (!saved) saved = localStorage.getItem('ro_survivors_helper_v14');
      if (saved) {
        const parsed = JSON.parse(saved);
        const merged = Object.assign({}, defaultConfig, parsed);

        // 依使用者需求：每次重整網頁時，統計數據 (進圖、通關、失敗、中斷) 自動重置為 0，保持當前會話全新統計
        merged.stats = Object.assign({}, defaultConfig.stats);
        // [AutoSell 改版新增] 補齊舊設定缺少的自動賣裝備欄位
        merged.autoSellQualities = Object.assign({}, defaultConfig.autoSellQualities, merged.autoSellQualities || {});

        for (const k of ['nativeAutoSkill', 'nativeAutoChest', 'hansAutoPick', 'hansFastFlip', 'hansSaveCards', 'hansSaveChests', 'hansCompactDrop', 'hansHideGround']) {
          if (typeof merged[k] !== 'boolean') merged[k] = false;
        }
        if (typeof merged.partyEnabled !== 'boolean') {
          merged.partyEnabled = Boolean(merged.autoReParty || merged.autoAcceptPartyCheck);
        }
        merged.autoAcceptPartyCheck = merged.partyEnabled;
        merged.autoReParty = merged.partyEnabled;

        // 掛機守護：若開啟自動恢復掛機且前次處於啟動狀態，則在重整或斷線重連後保持啟動
        if (merged.resumeOnReload && merged._runningBeforeReload) {
          merged.enabled = true;
          console.log('[RO Controller] 🔄 偵測到網頁重整前處於掛機中，自動恢復為啟動狀態！');
        } else {
          merged.enabled = false;
        }

        // 若舊版儲存了已移除的 keyword 策略，自動轉移至 rarity_first
        if (merged.cardStrategy === 'keyword') {
          merged.cardStrategy = 'rarity_first';
        }

        // 若舊版儲存了已移除的關卡 (7 關、8 關或 9 關)，自動轉移至 auto
        if (merged.targetStage === 'prt_castle' || merged.targetStage === 'orcs' || merged.targetStage === 'pyramid') {
          merged.targetStage = 'auto';
        }

        // 難度設定防呆補全
        if (!merged.difficulty || typeof merged.difficulty !== 'object') {
          merged.difficulty = Object.assign({}, defaultConfig.difficulty);
        } else {
          merged.difficulty = Object.assign({}, defaultConfig.difficulty, merged.difficulty);
        }
        // 台版 HANS 刷關等級防呆
        if (!Number.isInteger(merged.difficulty.tier) || merged.difficulty.tier < 1 || merged.difficulty.tier > 20) {
          merged.difficulty.tier = 1;
        }
        // 難度各項滑桿範圍防呆 (台版 HANS 支援 1.0~20.0 即 100%~2000%；國際版為 1.0~3.5)
        const maxDiffAllowed = IS_HANS_SERVER ? 20.0 : 3.5;
        for (const k of ['count', 'damage', 'hp', 'speed', 'events']) {
          const v = Number(merged.difficulty[k]);
          merged.difficulty[k] = (Number.isFinite(v) && v >= 1.0 && v <= maxDiffAllowed) ? v : 1.0;
        }
        // 國際版 T3 進階挑戰詞綴防呆
        for (const k of ['bossUp', 'revenge', 'totem', 'caster']) {
          if (typeof merged.difficulty[k] !== 'boolean') {
            merged.difficulty[k] = false;
          }
        }

        if (typeof merged.auto2xSpeed !== 'boolean') {
          merged.auto2xSpeed = true;
        }
        if (typeof merged.autoFestival !== 'boolean') {
          merged.autoFestival = false;
        }
        if (typeof merged.autoFestivalGacha !== 'boolean') {
          merged.autoFestivalGacha = true;
        }
        if (typeof merged.festivalGachaSkipAnim !== 'boolean') {
          merged.festivalGachaSkipAnim = true;
        }
        if (merged.departureMode !== 'normal' && merged.departureMode !== 'easy') {
          merged.departureMode = 'normal';
        }
        const parsedSpeed = parseInt(merged.departureSpeed, 10);
        merged.departureSpeed = (parsedSpeed >= 1 && parsedSpeed <= 3) ? parsedSpeed : 3;
        if (typeof merged.targetChapter !== 'number') {
          merged.targetChapter = 0;
        }
        if (typeof merged.targetLap !== 'number') {
          merged.targetLap = 0;
        }
        if (typeof merged.autoAcceptPartyCheck !== 'boolean') {
          merged.autoAcceptPartyCheck = false;
        }
        if (typeof merged.backgroundMode !== 'boolean' || !merged._bgEscDefaultOffV1) {
          if (!merged._bgEscDefaultOffV1) {
            merged.backgroundMode = false;
            merged.autoResume = false;
            merged._bgEscDefaultOffV1 = true;
          }
        }
        isBackgroundModeActive = !!merged.backgroundMode;
        if (typeof merged.autoLogin !== 'boolean' || !merged._autoLoginDefaultOnV3) {
          if (!merged._autoLoginDefaultOnV3) {
            merged.autoLogin = true;
            merged._autoLoginDefaultOnV3 = true;
          }
        }
        if (typeof merged.resumeOnReload !== 'boolean') {
          merged.resumeOnReload = true;
        }
        merged.charSlot = Math.max(1, Math.min(15, parseInt(merged.charSlot, 10) || 1));
        if (typeof merged.autoReloadOnLobbyIdle !== 'boolean') {
          merged.autoReloadOnLobbyIdle = false;
        }
        if (typeof merged.neverReplaceDeity !== 'boolean') {
          merged.neverReplaceDeity = typeof merged.itemSettings?.neverReplaceDeity === 'boolean'
            ? merged.itemSettings.neverReplaceDeity
            : true;
        }
        if (typeof merged.autoMovement !== 'boolean') {
          merged.autoMovement = true;
        }
        if (!['smart_loot', 'orbital', 'stationary_defense'].includes(merged.movementMode)) {
          merged.movementMode = 'smart_loot';
        }
        if (!merged.kitingRadius || merged.kitingRadius === 180) {
          merged.kitingRadius = 800;
        } else {
          merged.kitingRadius = Math.max(100, Math.min(1200, parseInt(merged.kitingRadius, 10) || 800));
        }
        if (typeof merged.autoReParty !== 'boolean') {
          merged.autoReParty = false;
        }
        if (!['leader', 'member'].includes(merged.partyRole)) {
          merged.partyRole = 'leader';
        }
        if (!Array.isArray(merged.partyInviteFriends)) {
          merged.partyInviteFriends = [];
        }
        // 互斥防呆：若開啟組隊同意且非隊長，自動進入地圖保持關閉
        if (merged.autoAcceptPartyCheck && merged.partyRole === 'member') {
          merged.autoEnterMap = false;
        }

        if (typeof merged.banishOnlyWhenSlotsFull !== 'boolean') {
          merged.banishOnlyWhenSlotsFull = true;
        }
        if (typeof merged.autoRerollCards !== 'boolean') {
          merged.autoRerollCards = true;
        }
        if (typeof merged.autoRerollAllAfterSingle !== 'boolean') {
          merged.autoRerollAllAfterSingle = true;
        }
        merged.autoRerollDeck = false;
        if (typeof merged.autoLootRoll !== 'boolean') {
          merged.autoLootRoll = true;
        }
        if (!['greed_need_legendary', 'all_greed', 'all_pass'].includes(merged.lootRollMode)) {
          merged.lootRollMode = 'greed_need_legendary';
        }

        // 統計數據防呆規格化
        if (!merged.stats || typeof merged.stats !== 'object') {
          merged.stats = Object.assign({}, defaultConfig.stats);
        } else {
          merged.stats.deaths = Number(merged.stats.deaths) || 0;
        }

        // 深度規格化整合 jobSettings，確保所有職業的 focus 與 banish 皆存在且為有效陣列 (防呆避免 TypeError)
        const cleanJobSettings = JSON.parse(JSON.stringify(DEFAULT_JOB_SETTINGS));
        if (parsed.jobSettings && typeof parsed.jobSettings === 'object') {
          for (const [jobKey, jobCfg] of Object.entries(parsed.jobSettings)) {
            if (cleanJobSettings[jobKey] && jobCfg && typeof jobCfg === 'object') {
              cleanJobSettings[jobKey] = {
                focus: Array.isArray(jobCfg.focus) ? jobCfg.focus : [...(cleanJobSettings[jobKey].focus || [])],
                banish: Array.isArray(jobCfg.banish) ? jobCfg.banish : [...(cleanJobSettings[jobKey].banish || [])]
              };
            }
          }
        }
        // 若使用舊版法師預設值，無縫升級為三導管標準箭術配置 (並確保所有非導管技能皆在放逐清單)
        if (cleanJobSettings.mage) {
          const oldMageFocus = JSON.stringify(cleanJobSettings.mage.focus);
          if (oldMageFocus === JSON.stringify(['火箭術', '雷爆術']) || oldMageFocus === JSON.stringify(['火箭術'])) {
            cleanJobSettings.mage.focus = [...DEFAULT_JOB_SETTINGS.mage.focus];
          }
          if (!Array.isArray(cleanJobSettings.mage.banish)) {
            cleanJobSettings.mage.banish = [...DEFAULT_JOB_SETTINGS.mage.banish];
          } else {
            DEFAULT_JOB_SETTINGS.mage.banish.forEach(bSkill => {
              if (!cleanJobSettings.mage.focus.includes(bSkill) && !cleanJobSettings.mage.banish.includes(bSkill)) {
                cleanJobSettings.mage.banish.push(bSkill);
              }
            });
          }
        }
        merged.jobSettings = cleanJobSettings;
        return merged;
      }
    } catch (e) {
      console.warn('[RO Controller] 讀取設定失敗，使用預設值', e);
    }
    const def = Object.assign({}, defaultConfig);
    def.jobSettings = JSON.parse(JSON.stringify(DEFAULT_JOB_SETTINGS));
    return def;
  }

  function saveConfig() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch (e) {
      console.warn('[RO Controller] 儲存設定失敗', e);
    }
  }

  // ==========================================
  // 3.1 選卡與道具選擇歷史紀錄庫 (Pick History Storage)
  // ==========================================
  const STORAGE_KEY_HISTORY = 'ro_survivors_pick_history_v1';

  function loadPickHistory() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_HISTORY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(0, 50);
      }
    } catch (e) {
      console.warn('[RO Controller] 讀取選卡歷史紀錄失敗', e);
    }
    return [];
  }

  function savePickHistory() {
    try {
      localStorage.setItem(STORAGE_KEY_HISTORY, JSON.stringify(pickHistory.slice(0, 50)));
    } catch (e) {
      console.warn('[RO Controller] 儲存選卡歷史紀錄失敗', e);
    }
  }

  let pickHistory = loadPickHistory();
  let currentPickActions = [];

  function recordPickHistory(type, cards, chosenIndex, chosenCard, actionsTaken = []) {
    try {
      if (!chosenCard || !cards || cards.length === 0) return;
      const idInfo = getCardSkillIdentity(chosenCard);
      const candidates = cards.map((c, i) => {
        const cName = c.querySelector('.pk-name')?.textContent?.trim() || `#${i + 1}`;
        const cSub = c.querySelector('.pk-sub')?.textContent?.trim() || '';
        const lines = Array.from(c.querySelectorAll('.pk-lines li'))
          .map(li => li.textContent.trim())
          .filter(Boolean);
        const cDesc = lines.join(' · ') || '';
        const cRarity = getCardRarity(c);
        const cId = getCardSkillIdentity(c);
        const isChosen = (i === chosenIndex);
        return {
          index: i,
          name: cName,
          sub: cSub,
          desc: cDesc,
          lines: lines,
          rarity: cRarity,
          rarityName: RARITY_NAMES[cRarity] || '普通',
          isColdClone: cId ? cId.isColdClone : false,
          originalSkill: cId ? cId.originalSkill : '',
          isChosen: isChosen
        };
      });

      const chosenLines = Array.from(chosenCard.querySelectorAll('.pk-lines li'))
        .map(li => li.textContent.trim())
        .filter(Boolean);
      const chosenDesc = chosenLines.join(' · ') || '';
      const chosenRarity = getCardRarity(chosenCard);
      const record = {
        id: Date.now() + '_' + Math.floor(Math.random() * 1000),
        timestamp: Date.now(),
        timeStr: new Date().toLocaleTimeString('zh-TW', { hour12: false }),
        type: type,
        typeName: type === 'deity' ? '👑 技能神祇' : (type === 'chest' ? '📦 寶箱道具' : (type === 'story' ? '📖 劇情獎勵' : '⭐ 升級技能')),
        totalCandidates: cards.length,
        chosenIndex: chosenIndex,
        chosenName: chosenCard.querySelector('.pk-name')?.textContent?.trim() || `#${chosenIndex + 1}`,
        chosenSub: chosenCard.querySelector('.pk-sub')?.textContent?.trim() || '',
        chosenDesc: chosenDesc,
        chosenLines: chosenLines,
        chosenRarity: chosenRarity,
        chosenRarityName: RARITY_NAMES[chosenRarity] || '普通',
        chosenIsClone: idInfo ? idInfo.isColdClone : false,
        chosenOriginalSkill: idInfo ? idInfo.originalSkill : '',
        candidates: candidates,
        actionsTaken: Array.isArray(actionsTaken) ? [...actionsTaken] : []
      };

      pickHistory.unshift(record);
      if (pickHistory.length > 50) {
        pickHistory = pickHistory.slice(0, 50);
      }
      savePickHistory();
      const histModal = document.getElementById('ro-helper-history-modal');
      if (histModal && histModal.style.display !== 'none') {
        renderHistoryModalContent();
      }
    } catch (e) {
      console.warn('[RO Controller] 記錄選卡歷史例外:', e);
    }
  }

  const config = loadConfig();

    // 取得該職業在遊戲中所有可選技能 (若為二轉進階職業，自動合併一轉基礎技能，且普攻去重置頂)
  function getJobSkills(jobKey) {
    const targetKey = jobKey || config.selectedJob || "swordsman";
    const job = JOB_DATABASE[targetKey];
    if (!job) return [];

    // 若為一轉基礎職業或無 base 定義，直接返回自身 skills
    if (!job.base || !JOB_DATABASE[job.base]) {
      return [...(job.skills || [])];
    }

    // 若為二轉進階職業，整合一轉基礎職業技能
    const baseJob = JOB_DATABASE[job.base];
    const combined = [];
    const seenNames = new Set();

    // 1. 保證普通攻擊排在第 1 位
    combined.push(BASIC_ATTACK_SKILL);
    seenNames.add("普通攻擊");
    seenNames.add("Basic Attack");

    // 2. 加入當前二轉進階職業的技能 (排除重複普攻)
    (job.skills || []).forEach(s => {
      if (s.id !== "basic_attack" && !seenNames.has(s.name)) {
        seenNames.add(s.name);
        combined.push(s);
      }
    });

    // 3. 加入一轉基礎職業的技能 (例如法師的火箭/冰箭/雷擊等)
    (baseJob.skills || []).forEach(s => {
      if (s.id !== "basic_attack" && !seenNames.has(s.name)) {
        seenNames.add(s.name);
        combined.push(s);
      }
    });

    return combined;
  }

  // 安全取得並規格化指定職業的技能配置 (確保 focus 與 banish 恆為 Array，防呆防爆)
  function getJobConfig(jobKey) {
    if (!config.jobSettings || typeof config.jobSettings !== 'object') {
      config.jobSettings = JSON.parse(JSON.stringify(DEFAULT_JOB_SETTINGS));
    }
    const def = DEFAULT_JOB_SETTINGS[jobKey] || { focus: [], banish: [] };
    if (!config.jobSettings[jobKey] || typeof config.jobSettings[jobKey] !== 'object') {
      config.jobSettings[jobKey] = JSON.parse(JSON.stringify(def));
    }
    const cur = config.jobSettings[jobKey];
    if (!Array.isArray(cur.focus)) {
      cur.focus = Array.isArray(def.focus) ? [...def.focus] : [];
    }
    if (!Array.isArray(cur.banish)) {
      cur.banish = Array.isArray(def.banish) ? [...def.banish] : [];
    }
    return cur;
  }

  // ==========================================
  // 4. 狀態機與計時器 (State & Timers)
  // ==========================================
  let isPickingCard = false;
  let isWalkingToNpc = false;
  let isSelectingLobby = false;
  let hasBanishedInThisPick = false;
  let pickerRetryTimer = null;
  let pickedActionAttempts = new Set();
  let cardPickerOpenedAt = 0; // 選卡介面開啟時間戳記 (看門狗防呆防卡死)
  let currentGameState = 'UNKNOWN';
  let lastKnownGameState = 'UNKNOWN';
  let lobbyEnteredAt = 0;              // 返回大廳的時間戳記 (用於結算後冷卻等待)
  let wasInParty = false;              // 記錄上局是否處於組隊狀態 (防剛回大廳瞬間單人搶進)
  let originalLeaderName = '';         // 記錄上一局或剛進大廳時的原隊長名稱 (隊員模式下用於偵測隊長退隊)
  const LOBBY_POST_RUN_COOLDOWN_MS = 15000; // 結算回大廳後之隊友同步安全緩衝期 (放寬至 15 秒)
  let partyLeaveTriggered = false;     // 本次返回大廳後是否已觸發過退隊重組
  let partyLeftAt = 0;                 // 退出隊伍的時間戳記 (退隊後伺服器狀態重置緩衝)
  let partyAllReadyAt = 0;             // 全員入隊且就緒的時間戳記 (出發前連線穩定緩衝)
  let lastInviteSentAt = 0;            // 上次向好友發送組隊邀請的時間戳記 (防狂點)
  let isLeavingParty = false;          // 是否正在執行退隊中

  // 🛡️ 組隊階梯式守護與防死迴圈逾時保護常數 (Two-Phase Party Scheme Guards)
  const SCHEME_A_WAIT_MEMBERS_TIMEOUT_MS = 60000;     // 方案 A：原生隊伍等待隊友最長時間 (60 秒)
  const SCHEME_A_NO_REPARTY_SOLO_TIMEOUT_MS = 120000; // 未勾選重組時：等待滿 120 秒後自行單人出發
  const REPARTY_LEADER_POST_LEAVE_COOLDOWN_MS = 10000;// 方案 B：隊長退出隊伍後等待 10 秒才開始重新發送邀請
  const PARTY_LEADER_INVITE_TIMEOUT_MS = 20000;       // 隊長邀請單一好友逾時 (20秒未入隊則略過)
  const PARTY_LEADER_WAIT_READY_TIMEOUT_MS = 60000;   // 隊長等隊友同頻道廣場就緒逾時 (60秒)
  const PARTY_MEMBER_WAIT_INVITE_TIMEOUT_MS = 90000;  // 隊員無隊伍待命逾時 (90秒後自動單人出發)
  const PARTY_MEMBER_WAIT_START_TIMEOUT_MS = 130000;  // 隊員在隊伍中等隊長出發逾時 (130秒後自動退隊出發)

  let memberWaitPartySince = 0;        // 隊員端無隊伍待命開始時間
  let memberPartyIdleSince = 0;        // 隊員端在隊伍中等隊長出發開始時間
  let leaderWaitReadySince = 0;        // 隊長端等待隊友就緒開始時間
  let friendInviteStats = {};          // 隊長發送邀請次數與時間戳記: { [friendName]: { count, firstSentAt } }
  let friendInviteSkipped = new Set(); // 本輪大廳已逾時略過的好友清單
  let festivalNavPhase = 0; // 0: 待命, 1: 走向遠征隊長座標, 2: 從隊長走向節慶主持人
  let navStepCount = 0;
  let statusTextEl = null;
  let statsEl = null;
  let stateBadgeEl = null;
  let jobSkillsContainer = null;
  let activeToastEl = null;
  let toastTimer = null;

  /**
   * 遊戲內懸浮半透明通知 Toast
   */
  function showToast(msg, durationMs = 2500) {
    try {
      if (!document.body) return;
      if (!activeToastEl) {
        activeToastEl = document.createElement('div');
        activeToastEl.id = 'ro-helper-toast';
        activeToastEl.style.cssText = `
          position: fixed;
          top: 24px;
          left: 50%;
          transform: translateX(-50%);
          background: rgba(15, 23, 42, 0.94);
          color: #f8fafc;
          border: 1px solid #38bdf8;
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.6), 0 0 12px rgba(56, 189, 248, 0.4);
          padding: 8px 18px;
          border-radius: 8px;
          font-size: 13px;
          font-weight: 600;
          z-index: 999999;
          pointer-events: none;
          transition: opacity 0.25s ease, transform 0.25s ease;
          text-align: center;
          letter-spacing: 0.5px;
        `;
        document.body.appendChild(activeToastEl);
      }
      activeToastEl.textContent = msg;
      activeToastEl.style.opacity = '1';
      activeToastEl.style.transform = 'translateX(-50%) translateY(0)';

      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        if (activeToastEl) {
          activeToastEl.style.opacity = '0';
          activeToastEl.style.transform = 'translateX(-50%) translateY(-10px)';
        }
      }, durationMs);
    } catch (e) {
      console.warn('[RO Controller] showToast 例外:', e);
    }
  }

  function updateStatus(text) {
    if (statusTextEl && statusTextEl.textContent !== text) {
      statusTextEl.textContent = text;
    }
  }

  function updateStateBadge(state) {
    if (!stateBadgeEl) return;
    const stateMap = {
      SPLASH: '標題畫面',
      CHAR_SELECT: '角色選擇',
      LOBBY: '普隆德拉大廳',
      LOBBY_PICKER: '🌐 選擇分流',
      STAGES_WINDOW: '關卡清單',
      FESTIVAL_WINDOW: '🏮 燈籠節活動',
      NPC_DIALOG: '出發確認',
      WIKI_WINDOW: '圖書館 (Wiki)',
      IN_COMBAT: '戰鬥中',
      CARD_PICKER: '⭐ 升級選卡中',
      PAUSED: '⏸️ 遊戲暫停中',
      STORY: '劇情對話',
      GAME_OVER: '戰鬥結算',
      UNKNOWN: '未知狀態'
    };
    stateBadgeEl.textContent = stateMap[state] || state;
  }

  function resetAllStats() {
    config.stats = {
      runsStarted: 0,
      victories: 0,
      deaths: 0,
      aborted: 0,
      cardsPicked: 0,
      restarts: 0,
      resumes: 0,
      lobbiesPicked: 0,
      festivalsEntered: 0,
      focusedSkills: 0,
      banishedSkills: 0
    };
    lastBattleWon = null;
    saveConfig();
    updateUIStats();
    showToast(t('stats_reset_toast') || '統計數據已重設為 0', 2000);
  }

  function updateUIStats() {
    if (statsEl) {
      const isEn = config.lang === 'en';
      const runs = config.stats.runsStarted || 0;
      const wins = config.stats.victories || 0;
      const deaths = config.stats.deaths || 0;
      const aborts = config.stats.aborted || 0;
      const deathColor = deaths > 0 ? '#f87171' : '#cbd5e1';
      const abortColor = aborts > 0 ? '#fbbf24' : '#cbd5e1';

      statsEl.innerHTML = `
        <div style="display: flex; align-items: center; justify-content: space-between; width: 100%;">
          <div>
            <span>${t('stats_runs')}: <b>${runs}</b></span> | <span style="color: #34d399;">${t('stats_victories')}: <b>${wins}</b></span> | <span style="color: ${deathColor};">${t('stats_deaths')}: <b>${deaths}</b></span> | <span style="color: ${abortColor};" title="${isEn ? 'Manual Exit / Disconnected' : '手動放棄 / ESC退出 / 斷線'}">${t('stats_aborted')}: <b>${aborts}</b></span>
          </div>
          <button id="ro-h-stats-reset-btn" class="ro-h-stats-reset-btn" title="${t('stats_reset_tooltip') || '點擊清除並重設所有統計數據'}">${t('stats_reset_btn') || '🧹 重設'}</button>
        </div>
      `;
      const resetBtn = document.getElementById('ro-h-stats-reset-btn');
      if (resetBtn) {
        resetBtn.onclick = (e) => {
          e.stopPropagation();
          resetAllStats();
        };
      }
    }
  }

  function isVisible(idOrEl) {
    const el = typeof idOrEl === 'string' ? document.getElementById(idOrEl) : idOrEl;
    if (!el) return false;
    return !el.classList.contains('hidden');
  }

  // 鍵盤移動與 NPC 識別控制函式
  function releaseAllMovementKeys() {
    const moveKeys = [
      { key: 'w', code: 'KeyW' },
      { key: 'a', code: 'KeyA' },
      { key: 's', code: 'KeyS' },
      { key: 'd', code: 'KeyD' }
    ];
    for (const k of moveKeys) {
      window.dispatchEvent(new KeyboardEvent('keyup', { key: k.key, code: k.code, bubbles: true }));
    }
    isWalkingToNpc = false;
  }

  function pressMoveKeys(keys, durationMs, callback) {
    for (const k of keys) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: k.key, code: k.code, bubbles: true }));
    }
    setTimeout(() => {
      for (const k of keys) {
        window.dispatchEvent(new KeyboardEvent('keyup', { key: k.key, code: k.code, bubbles: true }));
      }
      if (callback) callback();
    }, durationMs);
  }

  function isCaptainPrompt(text) {
    if (!text) return false;
    const t = text.toLowerCase();
    // 關鍵修復：加入 '船長'，支援台版官方互動對話「和船長說話」
    const match = t.includes('隊長') || t.includes('船長') || t.includes('captain') || t.includes('capitán') || t.includes('capitan') || t.includes('capitão') || t.includes('capitao') || t.includes('遠征') || t.includes('出征') || t.includes('expedition');
    const exclude = t.includes('圖書館') || t.includes('書庫') || t.includes('bibliotec') || t.includes('librar') || t.includes('主持人') || t.includes('使者') || t.includes('燈籠') || t.includes('anfitriona') || t.includes('festival') || t.includes('造型') || t.includes('stylist') || t.includes('鐵匠') || t.includes('herrero') || t.includes('smith') || t.includes('郵') || t.includes('correo') || t.includes('postman') || t.includes('司儀') || t.includes('坐騎') || t.includes('卡普拉') || t.includes('拍賣') || t.includes('轉生') || t.includes('回收');
    return match && !exclude;
  }

  function isFestivalPrompt(text) {
    if (!text) return false;
    const t = text.toLowerCase();
    const match = t.includes('主持人') || t.includes('節慶') || t.includes('使者') || t.includes('燈籠') || t.includes('anfitriona') || t.includes('festival') || t.includes('hostess') || t.includes('anfitriã') || t.includes('anfitria');
    const exclude = t.includes('隊長') || t.includes('船長') || t.includes('captain') || t.includes('capitán') || t.includes('capitan') || t.includes('圖書館') || t.includes('書庫') || t.includes('bibliotec') || t.includes('librar') || t.includes('造型') || t.includes('stylist') || t.includes('鐵匠') || t.includes('herrero') || t.includes('smith') || t.includes('郵') || t.includes('correo') || t.includes('postman') || t.includes('司儀') || t.includes('坐騎') || t.includes('卡普拉');
    return match && !exclude;
  }

  function isLibrarianPrompt(text) {
    if (!text) return false;
    const t = text.toLowerCase();
    return t.includes('圖書館') || t.includes('書庫') || t.includes('bibliotec') || t.includes('librar');
  }

  /**
   * 智慧 NPC 視覺標籤搜尋器 (自遊戲 DOM #lobby-labels 讀取投影座標)
   */
  function findNpcLabel(type) {
    const labels = Array.from(document.querySelectorAll('#lobby-labels .lobby-name.npc'));
    if (labels.length === 0) return null;

    if (type === 'festival') {
      if (IS_HANS_SERVER) return null; // 台版無獨立燈籠節 NPC (洛陽已整併至常規遠征)
      return labels.find(el => isFestivalPrompt(el.textContent)) || null;
    }
    if (type === 'captain') {
      return labels.find(el => isCaptainPrompt(el.textContent) || el.textContent.includes('遠征隊長') || el.textContent.includes('船長')) || null;
    }
    return null;
  }

  /**
   * 觸發遊戲原生 3D 空間點擊與 A* 避障尋路
   */
  function clickOnNpc(npcLabel) {
    if (!npcLabel) return false;
    const rect = npcLabel.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;

    // NPC 身體與腳底位於頭頂名字標籤下方約 30~45 像素
    const clientX = rect.left + rect.width / 2;
    const clientY = Math.min(window.innerHeight - 10, rect.bottom + 35);

    // 1. 桌面端 mouse 事件 (向最上層渲染畫布 canvas:last-child 派發 pointerdown 喚醒 ZM.go -> moveTo)
    const canvases = Array.from(document.querySelectorAll('#stage canvas, canvas'));
    const targetCanvas = canvases[canvases.length - 1] || document.getElementById('stage');
    if (targetCanvas) {
      targetCanvas.dispatchEvent(new PointerEvent('pointerdown', {
        clientX,
        clientY,
        button: 0,
        buttons: 1,
        pointerType: 'mouse',
        bubbles: true,
        cancelable: true
      }));
      window.dispatchEvent(new PointerEvent('pointerup', {
        clientX,
        clientY,
        button: 0,
        buttons: 0,
        pointerType: 'mouse',
        bubbles: true,
        cancelable: true
      }));
    }

    // 2. 觸控端 touch 事件 (向 #stage 派發 pointerdown 並向 window 派發 pointerup 喚醒原生 world3d.pickGround -> moveTo)
    const stage = document.getElementById('stage');
    if (stage) {
      stage.dispatchEvent(new PointerEvent('pointerdown', {
        clientX,
        clientY,
        button: 0,
        buttons: 1,
        pointerType: 'touch',
        bubbles: true,
        cancelable: true
      }));
      window.dispatchEvent(new PointerEvent('pointerup', {
        clientX,
        clientY,
        button: 0,
        buttons: 0,
        pointerType: 'touch',
        bubbles: true,
        cancelable: true
      }));
    }

    return true;
  }

  function detectGameState() {
    // 1. 選卡畫面 (最高優先權)
    if (isVisible('picker')) return 'CARD_PICKER';

    // 2. 暫停畫面
    if (isVisible('pause')) return 'PAUSED';

    // 3. 結算畫面
    if (isVisible('gameover')) return 'GAME_OVER';

    // 4. 劇情對話
    if (isVisible('story')) return 'STORY';

    // 5. 燈籠節活動視窗 (支援 #festival 或 .fe-splash)
    const feModalEl = document.querySelector('.fe-splash:not(.hidden)') || document.getElementById('festival');
    if (feModalEl && !feModalEl.classList.contains('hidden') && feModalEl.offsetWidth > 0) return 'FESTIVAL_WINDOW';
    if (isVisible('festival')) return 'FESTIVAL_WINDOW';

    // 5.1 圖書館 (Wiki) 視窗
    if (isVisible('wiki')) return 'WIKI_WINDOW';    // 6. 關卡選擇
    if (isVisible('stages')) return 'STAGES_WINDOW';

    // 6.5 全域 NPC 對話框/劇情彈窗偵測 (無論是否帶有 in-lobby 類名)
    const activeNpcDialog = document.querySelector('#npc-dialog:not(.hidden), .npc-window:not(.hidden), .ro-window.npc-window:not(.hidden)');
    if (activeNpcDialog && activeNpcDialog.offsetWidth > 0) {
      if (document.querySelector('#npc-dialog .lb-pick') || document.querySelector('#npc-dialog [data-lb]')) {
        return 'LOBBY_PICKER';
      }
      return 'NPC_DIALOG';
    }

    // 7. 大廳 (包含大廳內 NPC 對話框與分流選擇)
    if (document.body.classList.contains('in-lobby')) {
      return 'LOBBY';
    }

    // 8. 戰鬥中
    if (isVisible('hud') && !document.body.classList.contains('in-lobby')) return 'IN_COMBAT';

    // 9. 選角與標題畫面
    if (isVisible('charselect')) return 'CHAR_SELECT';
    const splashEl = document.getElementById('splash');
    const spPlay = document.getElementById('sp-play');
    if (splashEl && !splashEl.classList.contains('hidden') && spPlay && spPlay.offsetWidth > 0) return 'SPLASH';

    return 'UNKNOWN';
  }

  // ==========================================
  // 5. 智慧分析技能與道具的「級別/品質」
  // ==========================================
  function getCardRarity(cardEl) {
    if (!cardEl) return 0;

    const badge = (cardEl.querySelector('.pk-badge')?.textContent || '').trim().toLowerCase();
    if (badge.includes('傳說') || badge.includes('legend')) return 4;
    if (badge.includes('史詩') || badge.includes('epic') || badge.includes('épic')) return 3;
    if (badge.includes('稀有') || badge.includes('rare') || badge.includes('raro') || badge.includes('rara')) return 2;
    if (badge.includes('優良') || badge.includes('uncommon') || badge.includes('poco común')) return 1;
    if (badge.includes('普通') || badge.includes('common') || badge.includes('común')) return 0;

    const fullText = (cardEl.textContent || '').toLowerCase();
    if (fullText.includes('傳說') || fullText.includes('legend')) return 4;
    if (fullText.includes('史詩') || fullText.includes('epic') || fullText.includes('épic')) return 3;
    if (fullText.includes('稀有') || fullText.includes('rare') || fullText.includes('raro') || fullText.includes('rara')) return 2;
    if (fullText.includes('優良') || fullText.includes('uncommon') || fullText.includes('poco común')) return 1;

    const slot = cardEl.closest('.pk-slot');
    if (slot) {
      const qColor = (slot.style.getPropertyValue('--q') || '').trim().toLowerCase();
      if (qColor.includes('ffa500') || qColor.includes('orange')) return 4;
      if (qColor.includes('9f44f5') || qColor.includes('purple')) return 3;
      if (qColor.includes('2f7bff') || qColor.includes('blue')) return 2;
      if (qColor.includes('3ddc5a') || qColor.includes('green')) return 1;
      if (qColor.includes('f2f2f2') || qColor.includes('9aa6c4')) return 0;
    }

    return 0;
  }

  // ==========================================
  // 6. 特殊特權 (Perks: Focus, Banish, Reroll) 按鈕尋找器
  // ==========================================
  function getCardActionButtons(card) {
    if (!card) return [];
    const cardIdx = card.getAttribute('data-i');
    if (cardIdx !== null && cardIdx !== undefined) {
      const actBtns = Array.from(document.querySelectorAll(`.pk-act[data-act^="${cardIdx}:"]`));
      if (actBtns.length > 0) return actBtns;
    }
    const pop = card.closest('.pk-pop') || card.parentElement;
    if (pop) {
      const actBtns = Array.from(pop.querySelectorAll('.pk-act'));
      if (actBtns.length > 0) return actBtns;
    }
    const slot = card.closest('.pk-slot');
    if (slot) {
      const actBtns = Array.from(slot.querySelectorAll('.pk-act'));
      if (actBtns.length > 0) return actBtns;
    }
    return [];
  }

  function isFocusActButton(btn) {
    if (!btn) return false;
    const text = (btn.textContent || '').toLowerCase();
    const title = (btn.title || '').toLowerCase();

    // 排除放逐與重抽
    if (text.includes('banish') || text.includes('放逐') || text.includes('desterrar') || text.includes('banir') ||
        title.includes('banish') || title.includes('放逐') || title.includes('desterrar') || title.includes('banir') ||
        title.includes('不再出現') || title.includes('no volverá')) {
      return false;
    }
    if (text.includes('reroll') || text.includes('重抽') || text.includes('重洗') ||
        title.includes('reroll') || title.includes('重抽')) {
      return false;
    }

    // 命中專注
    if (text.includes('focus') || text.includes('專注') || text.includes('concentrar') || text.includes('enfocar') || text.includes('focar') ||
        title.includes('focus') || title.includes('專注') || title.includes('prioridad') || title.includes('優先') || title.includes('priority') || title.includes('prioridade')) {
      return true;
    }

    return false;
  }

  function isBanishActButton(btn) {
    if (!btn) return false;
    const text = (btn.textContent || '').toLowerCase();
    const title = (btn.title || '').toLowerCase();

    // 排除專注與重抽
    if (text.includes('focus') || text.includes('專注') || text.includes('concentrar') || text.includes('enfocar') || text.includes('focar') ||
        title.includes('focus') || title.includes('專注') || title.includes('prioridad') || title.includes('優先') || title.includes('priority')) {
      return false;
    }
    if (text.includes('reroll') || text.includes('重抽') || text.includes('重洗') ||
        title.includes('reroll') || title.includes('重抽')) {
      return false;
    }

    // 命中放逐
    if (text.includes('banish') || text.includes('放逐') || text.includes('desterrar') || text.includes('banir') ||
        title.includes('banish') || title.includes('放逐') || title.includes('desterrar') || title.includes('banir') ||
        title.includes('no volverá') || title.includes('不再出現') || title.includes('não voltará')) {
      return true;
    }

    return false;
  }

  function findFocusButton(card, attemptedSet = null) {
    const cardName = card ? (card.querySelector('.pk-name')?.textContent?.trim() || '') : '';
    const btns = getCardActionButtons(card);
    for (const btn of btns) {
      const actId = btn.getAttribute('data-act');
      const actKey = actId ? `${actId}_${cardName}` : null;
      if (attemptedSet && actKey && attemptedSet.has(actKey)) continue;
      if (isFocusActButton(btn) && !btn.disabled && !btn.classList.contains('disabled')) {
        const small = btn.querySelector('small');
        if (small && small.textContent.trim() === '0') continue;
        return btn;
      }
    }
    // 備用語意回退：若該卡有 2 個特權按鈕，在非 reroll 情況下，第一個通常為 Focus
    if (btns.length === 2 && !btns[0].disabled && !btns[0].classList.contains('disabled')) {
      const actId = btns[0].getAttribute('data-act');
      const actKey = actId ? `${actId}_${cardName}` : null;
      if (!attemptedSet || !actKey || !attemptedSet.has(actKey)) {
        if (!isBanishActButton(btns[0])) {
          const small = btns[0].querySelector('small');
          if (!small || small.textContent.trim() !== '0') return btns[0];
        }
      }
    }
    return null;
  }

  function findBanishButton(card, attemptedSet = null) {
    const cardName = card ? (card.querySelector('.pk-name')?.textContent?.trim() || '') : '';
    const btns = getCardActionButtons(card);
    for (const btn of btns) {
      const actId = btn.getAttribute('data-act');
      const actKey = actId ? `${actId}_${cardName}` : null;
      if (attemptedSet && actKey && attemptedSet.has(actKey)) continue;
      // 嚴格檢驗：必須明確是放逐按鈕 (isBanishActButton)，且絕不能是重抽按鈕！
      if (isBanishActButton(btn) && !btn.disabled && !btn.classList.contains('disabled')) {
        const small = btn.querySelector('small');
        if (small && small.textContent.trim() === '0') continue;
        return btn;
      }
    }
    return null;
  }

  function findRerollDeckButton(attemptedSet = null, deckSig = '') {
    const bar = document.getElementById('pk-bar');
    if (!bar || bar.classList.contains('hidden')) return null;
    const btns = bar.querySelectorAll('.pk-act');
    for (const btn of btns) {
      const actId = btn.getAttribute('data-act') || 'reroll_deck';
      const actKey = deckSig ? `${actId}_${deckSig}` : actId;
      if (attemptedSet && attemptedSet.has(actKey)) continue;
      const text = (btn.textContent || '').toLowerCase();
      const title = (btn.title || '').toLowerCase();
      if ((text.includes('reroll') || text.includes('重抽') || text.includes('重刷') || text.includes('重洗') ||
           title.includes('reroll') || title.includes('重抽') || title.includes('重刷') || title.includes('cambia todas') || title.includes('otras nuevas')) &&
          !btn.disabled && !btn.classList.contains('disabled')) {
        const small = btn.querySelector('small');
        if (small && small.textContent.trim() === '0') continue;
        return btn;
      }
    }
    return null;
  }

  function findRerollCardButton(card, attemptedSet = null) {
    const cardName = card ? (card.querySelector('.pk-name')?.textContent?.trim() || '') : '';
    const btns = getCardActionButtons(card);
    for (const btn of btns) {
      const actId = btn.getAttribute('data-act');
      const actKey = actId ? `${actId}_${cardName}` : null;
      if (attemptedSet && actKey && attemptedSet.has(actKey)) continue;
      const text = (btn.textContent || '').toLowerCase();
      const title = (btn.title || '').toLowerCase();
      if ((text.includes('reroll') || text.includes('重抽') || text.includes('重刷') ||
           title.includes('reroll') || title.includes('重抽') || title.includes('重刷') || title.includes('volver a tirar') || title.includes('otra mejora')) &&
          !btn.disabled && !btn.classList.contains('disabled')) {
        const small = btn.querySelector('small');
        if (small && small.textContent.trim() === '0') continue;
        return btn;
      }
    }
    return null;
  }

  /**
   * 確實派發特權按鈕點擊事件 (Focus + PointerDown/Up + MouseDown/Up + Click + Direct onclick)
   * 確保穿透遊戲內部事件處理並百分之百執行特權動作
   */
  function triggerActionButton(btn) {
    if (!btn) return;
    try { btn.focus(); } catch (e) {}
    try {
      btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      btn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      btn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
      btn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
      btn.click();
    } catch (e) {
      console.warn('[RO Controller] 派發按鈕點擊事件失敗:', e);
    }
    // 直接調用原生綁定的 onclick 事件函式作為最終保底
    if (typeof btn.onclick === 'function') {
      try {
        btn.onclick(new MouseEvent('click', { bubbles: true, cancelable: true }));
      } catch (e) {}
    }
  }

  // ==========================================
  // 7. 核心自動化邏輯 (Automation Handlers)
  // ==========================================

  /**
   * 自動隨機選擇大廳 (避開滿員大廳，防止卡住)
   */
  function handleLobbyPicker() {
    if (!config.autoSelectLobby || isSelectingLobby) return;

    const dialog = document.getElementById('npc-dialog');
    if (!dialog || dialog.classList.contains('hidden')) return;

    const lobbyBtns = Array.from(dialog.querySelectorAll('[data-lb]'));
    if (lobbyBtns.length === 0) return;

    isSelectingLobby = true;
    updateStatus('🌐 偵測到大廳選擇！正在挑選可用分流...');

    setTimeout(() => {
      try {
        const availableBtns = lobbyBtns.filter(btn => {
          return !btn.classList.contains('full') &&
                 !btn.disabled &&
                 !btn.classList.contains('disabled');
        });

        let targetBtn = null;
        if (availableBtns.length > 0) {
          const randomIndex = Math.floor(Math.random() * availableBtns.length);
          targetBtn = availableBtns[randomIndex];
          const name = targetBtn.querySelector('b')?.textContent || `Lobby #${targetBtn.dataset.lb}`;
          updateStatus(`🌐 隨機進入大廳: [${name}] (共 ${availableBtns.length} 個可用)`);
          console.log(`[RO Controller] 隨機選擇非滿員大廳: [${name}] (data-lb: ${targetBtn.dataset.lb})`);
        } else {
          console.warn('[RO Controller] 所有大廳皆顯示已滿，嘗試點擊單人大廳或備用按鈕');
          const soloBtn = Array.from(dialog.querySelectorAll('#npc-options button')).find(b =>
            (b.textContent || '').toLowerCase().includes('solo') ||
            (b.textContent || '').toLowerCase().includes('單人')
          );
          targetBtn = soloBtn || lobbyBtns[0];
          updateStatus('🌐 大廳皆滿員，進入單人/備用大廳...');
        }

        if (targetBtn) {
          targetBtn.click();
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
          config.stats.lobbiesPicked = (config.stats.lobbiesPicked || 0) + 1;
          saveConfig();
          updateUIStats();
        }
      } catch (err) {
        console.error('[RO Controller] 選擇大廳發生例外:', err);
      } finally {
        setTimeout(() => {
          isSelectingLobby = false;
        }, 1200);
      }
    }, 450);
  }

  /**
   * 遊戲暫停自動恢復
   */
  function handlePause() {
    if (!config.autoResume) return;
    const pauseEl = document.getElementById('pause');
    if (pauseEl && !pauseEl.classList.contains('hidden')) {
      const resumeBtn = document.getElementById('btn-resume');
      if (resumeBtn && !resumeBtn.classList.contains('hidden')) {
        updateStatus('⏸️ 偵測到遊戲暫停，自動點擊繼續...');
        resumeBtn.click();
        config.stats.resumes++;
        saveConfig();
        updateUIStats();
      }
    }
  }

  /**
   * 切換控制中心啟動/待命狀態並即時更新懸浮面板 UI
   */
  function setControllerEnabled(enabled) {
    config.enabled = !!enabled;
    config._runningBeforeReload = config.enabled;
    const toggleBtn = document.getElementById('ro-h-toggle-btn');
    if (toggleBtn) {
      toggleBtn.className = `ro-h-btn-main ${config.enabled ? 'ro-h-btn-stop' : 'ro-h-btn-start'}`;
      toggleBtn.textContent = config.enabled ? (typeof t === 'function' ? t('btn_stop') : '🛑 停止運作') : (typeof t === 'function' ? t('btn_start') : '▶️ 啟動運作');
    }
    if (!config.enabled) {
      releaseAllMovementKeys();
      festivalNavPhase = 0;
      navStepCount = 0;
    }
    updateStatus(config.enabled ? (typeof t === 'function' ? t('status_running') : '控制中心運作中...') : (typeof t === 'function' ? t('status_standby') : '待命中 (未啟動)'));
    saveConfig();
    // [AutoSell 改版新增] 啟動運作後優先賣裝備：武裝閘門，mainLoop 在大廳先跑賣裝備才放行刷關
    // 每次停止→啟動重置所有已執行旗標，避免上一輪殘留旗標造成假完成
    if (config.enabled && config.autoSellEnabled) {
      window.__autoSellStartGate = true;
      window.__autoSellStartRunning = false;
      window.__autoSellStartDone = false;
      window.__autoSellStartFailed = false;
      window.__autoSellUserStopped = false;
      window.__autoSellRunGen = (window.__autoSellRunGen || 0) + 1; // 新一輪世代，舊流程自動失效
      try { autoSellAbort = false; } catch (e) {}
      try { autoSellStatus('啟動後優先賣裝備：等待進入大廳執行...'); } catch (e) {}
    } else if (!config.enabled) {
      window.__autoSellStartGate = false;
      window.__autoSellStartRunning = false;
      window.__autoSellStartDone = false;
      window.__autoSellStartFailed = false;
      window.__autoSellUserStopped = true; // 賣裝備中按停止：結束後不要自動恢復刷關
      window.__autoSellRunGen = (window.__autoSellRunGen || 0) + 1;
      try { autoSellAbort = true; } catch (e) {} // 中止進行中的賣裝備流程
    }
  }
  const setHelperEnabled = setControllerEnabled;

  let lastLoginActionAt = 0;
  let lastMaintRetryAt = 0;

  /**
   * 標題、斷線重連與選角畫面自動登入處理
   * 角色編號計算：從左上第一排第一格為1，往右為2到底，換至第二排第一列，完全吻合 DOM 順序 slots[charSlot - 1]
   */
  function handleSplashAndLogin(state) {
    if (!config.autoLogin) return false;

    // 若已經在遊戲大廳中，且沒有斷線對話框，不執行登入流程
    if (document.body.classList.contains('in-lobby') && !document.querySelector('#npc-dialog.over-splash')) {
      return false;
    }

    const now = performance.now();

    // 1. 斷線、維護或閒置對話框處理 (#npc-dialog)
    const dialog = document.getElementById('npc-dialog');
    if (dialog && !dialog.classList.contains('hidden') && dialog.offsetWidth > 0) {
      const dialogText = (dialog.textContent || '').toLowerCase();

      // ⚠️ 關鍵防呆：若為正常「連線伺服器中 (Conectando...)」或「排隊中」，絕不可點擊取消！
      const isConnecting = dialogText.includes('conectando') ||
                           dialogText.includes('lo seguimos intentando') ||
                           dialogText.includes('intentando') ||
                           dialogText.includes('connecting') ||
                           dialogText.includes('espera');
      if (isConnecting) {
        updateStatus('🌐 正在連線伺服器中，請稍候...');
        return true; // 保持連線等待，絕不可誤點 Cancelar 造成斷線回退！
      }

      // 僅針對真正的維護、斷線、閒置或錯誤彈窗執行自動確認關閉 (涵蓋國際版英文、西班牙文、繁簡中文)
      const isOverSplash = dialog.classList.contains('over-splash');
      const isDisconnectOrMaint = isOverSplash ||
        dialogText.includes('mantenimiento') ||
        dialogText.includes('sin conexión') ||
        dialogText.includes('desconectado') ||
        dialogText.includes('ausente') ||
        dialogText.includes('error') ||
        dialogText.includes('disconnected') ||
        dialogText.includes('maintenance') ||
        dialogText.includes('timeout') ||
        dialogText.includes('session expired') ||
        dialogText.includes('connection lost') ||
        dialogText.includes('connection closed') ||
        dialogText.includes('server restart') ||
        dialogText.includes('reconnect') ||
        dialogText.includes('reinicio') ||
        dialogText.includes('斷線') ||
        dialogText.includes('維護') ||
        dialogText.includes('連線中斷');

      if (isDisconnectOrMaint) {
        if (now - lastLoginActionAt > 1500) {
          lastLoginActionAt = now;
          // ⚠️ 嚴格限定只點擊確認性質按鈕 (Aceptar / Vale / OK)，絕對禁止誤點 Cancelar！
          const confirmBtn = dialog.querySelector('#npc-options button.primary') ||
                             Array.from(dialog.querySelectorAll('button')).find(b => {
                               const bt = (b.textContent || '').toLowerCase();
                               return bt.includes('aceptar') || bt.includes('vale') || bt.includes('ok') || bt.includes('確定');
                             });
          if (confirmBtn) {
            updateStatus('⚠️ 偵測到斷線/伺服器通知，自動確認關閉...');
            confirmBtn.click();
            return true;
          }
        }
      }
    }

    // 2. 維修重試按鈕處理 (.sp-maint-retry)
    const maintRetryBtn = document.querySelector('.sp-maint-retry');
    if (maintRetryBtn && maintRetryBtn.offsetWidth > 0 && !maintRetryBtn.disabled) {
      if (now - lastMaintRetryAt > 4000) {
        lastMaintRetryAt = now;
        lastLoginActionAt = now;
        updateStatus('🔧 伺服器維護中，嘗試點擊重試連線...');
        maintRetryBtn.click();
        return true;
      }
      return true;
    }

    // 3. 角色選擇畫面處理 (#charselect)
    const charSelect = document.getElementById('charselect');
    const isCharSelectVisible = (charSelect && !charSelect.classList.contains('hidden') && charSelect.offsetWidth > 0) || state === 'CHAR_SELECT';
    if (isCharSelectVisible) {
      const slots = Array.from(document.querySelectorAll('#slots .slot'));
      if (slots.length > 0) {
        const targetSlotNum = Math.max(1, Math.min(15, parseInt(config.charSlot, 10) || 1));
        const targetIndex = targetSlotNum - 1;

        let chosenSlot = slots[targetIndex];
        let chosenIndex = targetIndex;

        // 若指定角色槽位為空，防呆尋找第一個有角色的槽位
        if (!chosenSlot || chosenSlot.classList.contains('empty')) {
          const firstNonEmptyIndex = slots.findIndex(s => !s.classList.contains('empty'));
          if (firstNonEmptyIndex !== -1) {
            chosenSlot = slots[firstNonEmptyIndex];
            chosenIndex = firstNonEmptyIndex;
          }
        }

        // 槽位尚未選中時先點擊選中角色
        if (chosenSlot && !chosenSlot.classList.contains('selected')) {
          if (now - lastLoginActionAt > 1000) {
            lastLoginActionAt = now;
            updateStatus(`👤 自動選擇角色槽位 #${chosenIndex + 1}...`);
            chosenSlot.click();
            return true;
          }
          return true;
        }

        // 點擊進入遊戲按鈕 (#btn-play)
        const btnPlay = document.getElementById('btn-play');
        if (btnPlay && !btnPlay.disabled && btnPlay.offsetWidth > 0) {
          if (now - lastLoginActionAt > 1200) {
            lastLoginActionAt = now;
            updateStatus(`🎮 角色 #${chosenIndex + 1} 就緒，進入普隆德拉...`);
            btnPlay.click();
            // 進入遊戲大廳後自動啟動進行後續運作
            setHelperEnabled(true);
            showToast(`🎉 自動登入成功！已啟動運作 (角色 #${chosenIndex + 1})`, 3000);
            return true;
          }
          return true;
        }
      }
      return true;
    }

    // 4. 標題畫面登入按鈕處理 (#splash / #sp-play)
    const splash = document.getElementById('splash');
    const spPlay = document.getElementById('sp-play');
    const spLoginPane = document.getElementById('sp-login');
    const spRegisterPane = document.getElementById('sp-register');
    const isLoginOrRegisterActive = (spLoginPane && !spLoginPane.classList.contains('hidden')) ||
                                    (spRegisterPane && !spRegisterPane.classList.contains('hidden')) ||
                                    (document.activeElement && document.activeElement.tagName === 'INPUT');

    // ⚠️ 使用者正在手動輸入帳號密碼或停留在登入/註冊分頁時，絕對不自動點擊開始！
    if (isLoginOrRegisterActive) {
      return false;
    }

    const isSplashVisible = (splash && !splash.classList.contains('hidden') && splash.offsetWidth > 0) || state === 'SPLASH';
    // 必須等到資源載入完畢 (具備 ready class 且非 maintenance)
    const isPlayReady = spPlay && spPlay.offsetWidth > 0 && !spPlay.disabled && spPlay.classList.contains('ready') && !spPlay.classList.contains('maint');
    if (isSplashVisible && isPlayReady) {
      if (now - lastLoginActionAt > 1500) {
        lastLoginActionAt = now;
        updateStatus('🎮 標題畫面：點擊開始遊戲...');
        spPlay.click();
        return true;
      }
      return true;
    }

    return false;
  }

  // ==========================================
  // 🔄 大廳閒置/卡死 4 分鐘超時自動重整 (Lobby Idle 4min Auto Reload)
  // 當處於啟動狀態且在普隆德拉大廳超過 4 分鐘未進圖或動作，自動執行 location.reload() (F5)
  // ==========================================
  const LOBBY_IDLE_TIMEOUT_MS = 4 * 60 * 1000; // 4 分鐘 (240,000 ms)
  let lobbyIdleStartAt = 0;

  /**
   * 檢查是否卡在大廳超過 4 分鐘無動作，若超時則自動執行網頁重整 (F5)
   */
  function checkLobbyIdleTimeout() {
    if (!config.enabled || !config.autoReloadOnLobbyIdle) {
      lobbyIdleStartAt = 0;
      return false;
    }

    const now = performance.now();
    if (!lobbyIdleStartAt) {
      lobbyIdleStartAt = now;
      return false;
    }

    const elapsed = now - lobbyIdleStartAt;
    if (elapsed >= LOBBY_IDLE_TIMEOUT_MS) {
      console.warn(`[RO Controller] ⚠️ 卡在大廳超過 4 分鐘 (${Math.round(elapsed / 1000)} 秒) 未進圖，執行自動重整網頁 (F5)...`);
      updateStatus('⚠️ 大廳超時 4 分鐘無動作，正在重整網頁 (F5)...');
      showToast('⚠️ 大廳卡死逾 4 分鐘，正在重新整理網頁...', 3000);
      lobbyIdleStartAt = now + 60000; // 防連鎖重複呼叫
      setTimeout(() => {
        location.reload();
      }, 500);
      return true;
    }

    return false;
  }

  // ==========================================
  // 🤝 組隊自動出發確認處理 (Party Ready Check / 跟車模式)
  // 當隊長在隊伍中點選「出發」時，隊員端會彈出 #npc-dialog，
  // 標題通常為「Grupo」或「隊伍」，內文包含「quiere salir con el grupo」或「想與隊伍出發」，
  // 選項包含「No」(拒絕) 與「¡Listo!」(就緒/同意，包含 class .primary)。
  // 開啟 autoAcceptPartyCheck 時，自動偵測並點擊同意出發。
  // ==========================================
  function handlePartyCheck() {
    if (!config.partyEnabled && !config.autoAcceptPartyCheck) return false;
    const dialog = document.getElementById('npc-dialog');
    if (!dialog || dialog.classList.contains('hidden')) return false;

    const npcName = (document.getElementById('npc-name')?.textContent || '').toLowerCase().trim();
    const npcText = (document.getElementById('npc-text')?.textContent || '').toLowerCase().trim();
    const dialogFullText = (dialog.textContent || '').toLowerCase();
    const optionsBtns = Array.from(dialog.querySelectorAll('#npc-options button'));

    // 1. 優先檢查：隊長在不同分流頻道，跟隨隊長切換分流 (Ir al canal / 跟隨隊長)
    // 遊戲原生邏輯：v && Ce(d("Grupo"), d("El líder del grupo está en el canal {c}. ¿Vas con él?", {c: v}), [{label: d("Quedarme")}, {label: d("Ir al canal {c}"), primary: !0, run: () => this.hop(v)}])
    const isHopWithLeader = dialogFullText.includes('líder del grupo está en el canal') ||
                            dialogFullText.includes('vas con él') ||
                            (dialogFullText.includes('canal') && dialogFullText.includes('líder')) ||
                            (dialogFullText.includes('分流') && dialogFullText.includes('隊長'));
    if (isHopWithLeader) {
      const hopBtn = dialog.querySelector('#npc-options button.primary') ||
                     optionsBtns.find(b => {
                       const t = (b.textContent || '').toLowerCase();
                       return t.includes('ir al canal') || t.includes('canal') || t.includes('前往') || t.includes('跟隨');
                     });
      if (hopBtn) {
        wasInParty = true;
        updateStatus('🤝 偵測到隊長在不同分流，自動跟隨切換至隊長頻道...');
        console.log('[RO Controller] 🤝 跟隨隊長切換大廳分流 (Party Hop Channel)');
        hopBtn.click();
        hopBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        hopBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
        return true;
      }
    }

    const isPartyTitle = npcName.includes('隊伍') || npcName.includes('組隊') || npcName.includes('grupo') || npcName.includes('party');

    // 2. 隊伍邀請 / 跨分流組隊邀請確認 (Aceptar / 接受入隊)
    // 支援多語言：中文 (邀請你加入隊伍/邀請加入/組隊邀請)、英文 (invites you to their party/invite)、西文 (te invita a su grupo)
    const isPartyInvite = dialogFullText.includes('invit') ||
                          dialogFullText.includes('邀請') ||
                          dialogFullText.includes('convid') ||
                          dialogFullText.includes('te invita') ||
                          dialogFullText.includes('a su grupo') ||
                          (isPartyTitle && (dialogFullText.includes('加入') || dialogFullText.includes('join')));

    if (isPartyInvite) {
      const acceptBtn = dialog.querySelector('#npc-options button.primary') ||
                        optionsBtns.find(b => {
                          const t = (b.textContent || '').toLowerCase();
                          return t.includes('aceptar') || t.includes('接受') || t.includes('同意') ||
                                 t.includes('accept') || t.includes('agree') || t.includes('join') ||
                                 t.includes('sim') || t.includes('yes');
                        }) ||
                        (optionsBtns.length === 2 ? optionsBtns[1] : null);

      if (acceptBtn) {
        wasInParty = true;
        partyLeaveTriggered = true; // 關鍵！標記已處於新隊伍，避免剛入隊又被自身退隊重組腳本退掉
        try {
          const m = dialogFullText.match(/<b>(.*?)<\/b>/i) || dialog.innerHTML.match(/<b>(.*?)<\/b>/i);
          if (m && m[1]) {
            const inviter = m[1].replace(/<[^>]+>/g, '').trim();
            if (inviter) originalLeaderName = inviter;
          }
        } catch (e) {}
        if (gameOverRestartTimer) {
          clearTimeout(gameOverRestartTimer);
          gameOverRestartTimer = null;
        }
        updateStatus('🤝 偵測到隊長隊伍邀請，自動點擊同意加入...');
        console.log('[RO Controller] 🤝 自動同意隊伍邀請 (Accept Party Invite)');
        acceptBtn.click();
        acceptBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        acceptBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));

        // 若此時在結算畫面，立即加速重開進入大廳與隊長會合
        if (isVisible('gameover')) {
          const curBtn = document.getElementById('btn-restart');
          if (curBtn && !curBtn.disabled) {
            curBtn.click();
            curBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
            curBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
          }
        }
        return true;
      }
    }

    // 3. 隊伍出發準備確認 (Party Ready Check -> ¡Listo! / 就緒 / 出發)
    const isPartyReadyText = dialogFullText.includes('quiere salir con el grupo') || dialogFullText.includes('salir con el grupo') ||
                             dialogFullText.includes('quiere salir') || dialogFullText.includes('head out') || dialogFullText.includes('ready to go') ||
                             dialogFullText.includes('想與隊伍出發') || dialogFullText.includes('隊伍出發') ||
                             dialogFullText.includes('準備出發') || dialogFullText.includes('出發') ||
                             dialogFullText.includes('partir con el grupo') ||
                             (isPartyTitle && (dialogFullText.includes('listo') || dialogFullText.includes('就緒') || dialogFullText.includes('ready')));

    if (isPartyTitle && isPartyReadyText) {
      wasInParty = true;
      // 尋找確認/同意按鈕 (通常具有 .primary 樣式，標籤為 ¡Listo!, 就緒, 準備, 出發, Yes, Ready 等)
      const primaryBtn = dialog.querySelector('#npc-options button.primary') ||
                         optionsBtns.find(btn => {
                           const t = (btn.textContent || '').toLowerCase();
                           return t.includes('listo') || t.includes('就緒') || t.includes('準備') ||
                                  t.includes('出發') || t.includes('ready') || t.includes('si') ||
                                  t.includes('sí') || t.includes('yes') || t.includes('ok');
                         }) ||
                         (optionsBtns.length === 2 ? optionsBtns[1] : null);

      if (primaryBtn) {
        updateStatus('🤝 偵測到隊長發起出發確認，自動點擊同意 (¡Listo!/就緒)...');
        console.log('[RO Controller] 🤝 觸發組隊自動同意出發 (Party Ready Check)');
        primaryBtn.click();
        primaryBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        primaryBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
        return true;
      }
    }
    return false;
  }

  // ==========================================
  // 🤝 組隊隊員狀態與廣場就緒嚴格檢查 (Party Readiness Guard)
  // 分析 #party-frame，確認當前是否在組隊中、是否為隊長、以及所有隊友是否皆在同一分流廣場就緒
  // 若隊友處於 .off (離線/載入中)、.pf-hop (在其他分流頻道)、或不在廣場/在隊伍遊戲中，
  // 隊長端絕對禁止開啟關卡或出發，等待隊友全數返回大廳當前頻道！
  // ==========================================
  function checkPartyReadiness() {
    const partyFrame = document.getElementById('party-frame');
    const isFrameVisible = partyFrame && !partyFrame.classList.contains('hidden') && partyFrame.style.display !== 'none';
    const rows = partyFrame ? Array.from(partyFrame.querySelectorAll('.pf-row')) : [];

    // 關鍵保護：若使用者完全未開啟組隊功能，且遊戲畫面上沒有 >1 人的實體隊伍，強制判定為單人模式
    if (!config.partyEnabled && !config.autoReParty) {
      if (!isFrameVisible || rows.length <= 1) {
        wasInParty = false;
        return {
          inParty: false,
          isLeader: false,
          ready: true,
          memberCount: rows.length,
          reason: '單人模式 (未開啟組隊)'
        };
      }
    }

    const timeSinceLobby = lobbyEnteredAt > 0 ? (performance.now() - lobbyEnteredAt) : 999999;

    // 1. 若畫面上有隊伍面板且成員大於 1 人，記錄處於組隊狀態
    if (isFrameVisible && rows.length > 1) {
      wasInParty = true;
    } else {
      // 隊伍面板不存在或只有自己一人在隊伍框中 (無隊伍或單人模式)
      // 關鍵保護：必須在開啟組隊功能的前提下，若上一局為組隊，或設定為隊長且有勾選隊友，才在緩衝期內等待隊伍同步！
      const isConfiguredParty = (config.partyEnabled || config.autoReParty) && (wasInParty || (config.partyRole === 'leader' && (config.partyInviteFriends?.length || 0) > 0));
      const partyWaitLimit = config.autoReParty ? SCHEME_A_WAIT_MEMBERS_TIMEOUT_MS : SCHEME_A_NO_REPARTY_SOLO_TIMEOUT_MS;
      if (isConfiguredParty && timeSinceLobby < partyWaitLimit) {
        const sec = Math.max(1, Math.ceil((partyWaitLimit - timeSinceLobby) / 1000));
        return {
          inParty: true,
          isLeader: config.partyRole === 'leader',
          ready: false,
          memberCount: rows.length,
          reason: `隊伍資料同步與成員載入中 (${sec}s)...`
        };
      }
      // 超過緩衝期，或本來就不是組隊狀態：徹底解除 wasInParty 標記，確認為單人模式！
      wasInParty = false;
      return {
        inParty: false,
        isLeader: false,
        ready: true,
        memberCount: rows.length,
        reason: '單人模式'
      };
    }

    // 檢查是否為隊長
    const myRow = partyFrame.querySelector('.pf-row.me');
    const isLeader = partyFrame.classList.contains('leader') ||
                     (myRow && Boolean(myRow.querySelector('.pf-lead')));

    // 取得所有隊友 (排除自己)
    const teammateRows = Array.from(partyFrame.querySelectorAll('.pf-row:not(.me)'));
    if (teammateRows.length === 0) {
      return {
        inParty: true,
        isLeader,
        ready: true,
        memberCount: rows.length,
        reason: '無其他隊友'
      };
    }

    // 隊員端：記錄持有 .pf-lead 的隊友為原隊長名稱
    if (!isLeader) {
      const leadRow = partyFrame.querySelector('.pf-row:not(.me):has(.pf-lead)') ||
                      partyFrame.querySelector('.pf-row:not(.me) .pf-lead')?.closest('.pf-row');
      if (leadRow) {
        const leadName = (leadRow.querySelector('.pf-name b')?.textContent ||
                          leadRow.querySelector('.pf-name')?.childNodes[0]?.textContent || '').trim();
        if (leadName) {
          originalLeaderName = leadName;
        }
      }
    }

    const notReadyList = [];
    for (const row of teammateRows) {
      const name = row.querySelector('.pf-name b')?.textContent?.trim() ||
                   row.querySelector('.pf-name')?.childNodes[0]?.textContent?.trim() ||
                   '隊友';
      const isOff = row.classList.contains('off');
      const hasHopBtn = Boolean(row.querySelector('.pf-hop'));
      const whereEl = row.querySelector('.pf-where');
      const whereText = (whereEl?.textContent || '').trim();
      const whereLower = whereText.toLowerCase();

      // 檢查是否不在同頻道廣場 (離線、載入中、在其他頻道、Fuera de la plaza、En la partida del grupo)
      const isNotInPlaza = isOff ||
                           hasHopBtn ||
                           whereLower.includes('fuera') ||
                           whereLower.includes('partida') ||
                           whereLower.includes('不在廣場') ||
                           whereLower.includes('遊戲中') ||
                           whereLower.includes('載入');

      if (isNotInPlaza) {
        let statusDesc = whereText;
        if (hasHopBtn) {
          statusDesc = `在其他頻道 (${whereText.replace(/Ir/i, '').trim()})`;
        } else if (whereLower.includes('fuera') || whereLower.includes('不在廣場')) {
          statusDesc = '不在廣場';
        } else if (whereLower.includes('partida') || whereLower.includes('遊戲中')) {
          statusDesc = '在隊伍遊戲中';
        } else if (isOff) {
          statusDesc = '離線/載入中';
        }
        notReadyList.push(`${name} [${statusDesc}]`);
      }
    }

    if (notReadyList.length > 0) {
      return {
        inParty: true,
        isLeader,
        ready: false,
        memberCount: rows.length,
        reason: notReadyList.join(', ')
      };
    }

    return {
      inParty: true,
      isLeader,
      ready: true,
      memberCount: rows.length,
      reason: '全員在廣場就緒'
    };
  }

  // ==========================================
  // 👥 好友管理與自動退隊重組 (Friends & Auto Re-Party)
  // ==========================================

  /**
   * 讀取遊戲內當前好友清單 (自 #fr-body 取得所有好友資料)
   */
  function getGameFriendsList() {
    const frBody = document.getElementById('fr-body');
    if (!frBody) return [];
    const rows = Array.from(frBody.querySelectorAll('.fr-row:not(.ask)'));
    return rows.map(row => {
      const name = (row.querySelector('[data-name]')?.dataset.name ||
                    row.querySelector('.fr-name')?.textContent?.replace('▾', '').trim() ||
                    row.querySelector('b')?.textContent?.trim() || '').trim();
      const isOn = row.classList.contains('on');
      const whereEl = row.querySelector('.fr-where');
      const where = (whereEl?.textContent || '').trim() || (isOn ? '在線' : '離線');
      const hasInviteBtn = Boolean(row.querySelector('button[data-act="invite"]'));
      const inParty = where.includes('En grupo') || where.includes('隊伍中') || where.includes('grupo');
      return { name, isOn, where, hasInviteBtn, inParty, rowEl: row };
    }).filter(f => Boolean(f.name));
  }

  /**
   * 觸發遊戲原生好友介面更新快取
   */
  function refreshFriendsList() {
    const btn = document.getElementById('lobby-friends');
    if (btn) {
      btn.click();
      setTimeout(() => {
        const closeBtn = document.getElementById('fr-close');
        if (closeBtn && isVisible('friends')) {
          closeBtn.click();
        }
      }, 150);
    }
  }

  /**
   * 向指定好友發送組隊邀請 (DOM 行內按鈕或選單邀請)
   */
  function inviteFriend(friendName) {
    if (!friendName) return false;
    const cleanTarget = friendName.trim().toLowerCase();

    // 1. 優先檢查 #fr-body 內的好友列表
    const frBody = document.getElementById('fr-body');
    if (frBody) {
      const rows = Array.from(frBody.querySelectorAll('.fr-row:not(.ask)'));
      for (const row of rows) {
        const name = (row.querySelector('[data-name]')?.dataset.name ||
                      row.querySelector('.fr-name')?.textContent?.replace('▾', '').trim() ||
                      row.querySelector('b')?.textContent?.trim() || '').trim().toLowerCase();
        if (name === cleanTarget) {
          // 情況 A：存在行內直接邀請按鈕 [data-act="invite"] (跨分流/跨大廳遠程邀請)
          const inviteBtn = row.querySelector('button[data-act="invite"]');
          if (inviteBtn && !inviteBtn.disabled) {
            console.log(`[RO Controller] 💌 點擊好友行內邀請按鈕: ${friendName}`);
            inviteBtn.click();
            inviteBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
            inviteBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
            return true;
          }

          // 情況 B：點擊好友名字按鈕展開 player-menu 選單進行邀請
          const nameBtn = row.querySelector('.fr-name[data-act="menu"]');
          if (nameBtn) {
            nameBtn.click();
            setTimeout(() => {
              const playerMenu = document.getElementById('player-menu');
              if (playerMenu) {
                const menuInviteBtn = Array.from(playerMenu.querySelectorAll('button')).find(b => {
                  const t = (b.textContent || '').toLowerCase();
                  return t.includes('invitar') || t.includes('邀請') || t.includes('invite');
                });
                if (menuInviteBtn && !menuInviteBtn.disabled) {
                  console.log(`[RO Controller] 💌 點擊選單邀請按鈕: ${friendName}`);
                  menuInviteBtn.click();
                  menuInviteBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
                  menuInviteBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
                } else {
                  // 若無邀請按鈕（如對方已入隊或忙碌），點擊關閉選單
                  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
                }
              }
            }, 120);
            return true;
          }
        }
      }
    }

    // 2. 若好友視窗尚未渲染，點擊打開好友視窗後重試
    const friendsBtn = document.getElementById('lobby-friends');
    if (friendsBtn && !isVisible('friends')) {
      friendsBtn.click();
      setTimeout(() => {
        inviteFriend(friendName);
        setTimeout(() => {
          const closeBtn = document.getElementById('fr-close');
          if (closeBtn && isVisible('friends')) closeBtn.click();
        }, 400);
      }, 200);
      return true;
    }

    return false;
  }

  /**
   * 自動退出當前隊伍 (Leave Party)
   */
  function leaveParty() {
    if (isLeavingParty) return false;
    const partyFrame = document.getElementById('party-frame');
    if (!partyFrame || partyFrame.classList.contains('hidden') || partyFrame.style.display === 'none') {
      return false;
    }
    const leaveBtn = partyFrame.querySelector('button.pf-leave[data-leave="1"]') ||
                     partyFrame.querySelector('button[data-leave]') ||
                     partyFrame.querySelector('.pf-leave');
    if (leaveBtn) {
      isLeavingParty = true;
      console.log('[RO Controller] 🚪 點擊退出隊伍按鈕 (Leave Party)');
      leaveBtn.click();
      leaveBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      leaveBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));

      // 檢查並確認彈窗 (Salir)
      setTimeout(() => {
        try {
          const dialog = document.getElementById('npc-dialog');
          if (dialog && !dialog.classList.contains('hidden')) {
            const dialogText = (dialog.textContent || '').toLowerCase();
            if (dialogText.includes('salir') || dialogText.includes('grupo') || dialogText.includes('隊伍')) {
              const confirmBtn = dialog.querySelector('#npc-options button.primary') ||
                                 Array.from(dialog.querySelectorAll('#npc-options button')).find(b => {
                                   const t = (b.textContent || '').toLowerCase();
                                   return t.includes('salir') || t.includes('離開') || t.includes('退出') || t.includes('si') || t.includes('sí') || t.includes('yes');
                                 });
              if (confirmBtn) {
                console.log('[RO Controller] 🚪 確認退出隊伍對話框 (Confirm Leave Party)');
                confirmBtn.click();
                confirmBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
                confirmBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
              }
            }
          }
        } finally {
          setTimeout(() => {
            isLeavingParty = false;
          }, 800);
        }
      }, 180);
      return true;
    }
    return false;
  }

  /**
   * 手動或自動解除所有組隊狀態，立即回歸單人模式 (Reset to Solo)
   */
  /**
   * 清除組隊內部狀態與殘留資料 (Clear Party State)
   * 當使用者開啟/關閉組隊功能、切換隊長隊員身分、或場次結束時呼叫
   */
  function clearPartyState(leaveCurrentParty = true) {
    wasInParty = false;
    originalLeaderName = '';
    isLeavingParty = false;
    partyLeaveTriggered = false;
    partyLeftAt = 0;
    partyAllReadyAt = 0;
    lastInviteSentAt = 0;
    memberWaitPartySince = 0;
    memberPartyIdleSince = 0;
    leaderWaitReadySince = 0;
    friendInviteStats = {};
    friendInviteSkipped.clear();

    if (leaveCurrentParty) {
      leaveParty();
    }
    console.log('[RO Controller] 🧹 已清空組隊暫存狀態 (Clear Party State)');
  }

  function resetToSolo() {
    clearPartyState(true);

    config.partyEnabled = false;
    config.partyRole = 'leader';
    config.autoEnterMap = true;
    config.autoAcceptPartyCheck = false;
    config.autoReParty = false;

    saveConfig();

    const enterCb = document.getElementById('ro-h-auto-enter');
    const partyEnabledCb = document.getElementById('ro-h-party-enabled');
    const partySub = document.getElementById('ro-h-party-sub');
    const partyRoleSel = document.getElementById('ro-h-party-role');
    const leaderFriendsBox = document.getElementById('ro-h-leader-friends-box');
    const memberInfoBox = document.getElementById('ro-h-member-info-box');

    if (enterCb) enterCb.checked = true;
    if (partyEnabledCb) partyEnabledCb.checked = false;
    if (partySub) partySub.style.display = 'none';
    if (partyRoleSel) partyRoleSel.value = 'leader';
    if (leaderFriendsBox) leaderFriendsBox.style.display = 'none';
    if (memberInfoBox) memberInfoBox.style.display = 'none';

    updateStatus('🚶 已重設為單人模式 (自動進入地圖已開啟)');
    showToast('🚶 已解除組隊狀態，回歸單人模式！', 2500);
  }

  /**
   * 👥 組隊核心流程管理器 (Party Flow Manager) - 簡潔穩定求穩版
   *
   * 核心原則：
   * 1. 隊員 (Member)：
   *    - 在大廳一律原地待命等待隊長邀請，絕對不自行尋路進圖或開啟 NPC！
   *    - 不執行任何逾時強制轉單人自救邏輯，始終維持待命！
   *    - 若在隊伍中，等待隊長帶隊進場；若隊長退隊或只剩自己，跟隨退隊回到無隊伍待命。
   * 2. 隊長 (Leader)：
   *    - 剛回大廳給予 2.5 秒緩衝期讓遊戲渲染完畢。
   *    - 檢查勾選名單：名單上有任何成員未在隊伍時，每隔 3.0 秒發送邀請，原地持續等待。
   *    - 名單全員入隊後，檢查是否全員在同頻道廣場就緒 (checkPartyReadiness)；就緒後穩定期 2.0 秒，然後出發進圖 (handleEnterMap)。
   *    - 不執行超時放生單人進圖邏輯，徹底求穩！
   * 3. 結束一場遊戲時：
   *    - 不論隊長或隊員，回到大廳時均自動離開舊隊伍 (leaveParty)，清空狀態重新開始。
   */
  function handlePartyFlow() {
    if (!config.partyEnabled && !config.autoReParty) return false;
    const state = detectGameState();
    if (state !== 'LOBBY' && state !== 'FESTIVAL_WINDOW' && state !== 'STAGES_WINDOW' && state !== 'NPC_DIALOG') return false;

    // ──────────────────────────────────────────
    // 1. 隊員模式 (Member)
    // ──────────────────────────────────────────
    if (config.partyRole === 'member') {
      releaseAllMovementKeys();
      // 確保隊員絕對不自行尋路進圖
      config.autoEnterMap = false;

      const partyFrame = document.getElementById('party-frame');
      const isPartyVisible = partyFrame && !partyFrame.classList.contains('hidden') && partyFrame.style.display !== 'none';
      const rows = isPartyVisible ? Array.from(partyFrame.querySelectorAll('.pf-row')) : [];
      const myRow = partyFrame?.querySelector('.pf-row.me');
      const amILeader = Boolean(myRow?.querySelector('.pf-lead')) || Boolean(partyFrame?.classList.contains('leader'));

      if (isPartyVisible && rows.length > 0) {
        // 在隊伍中
        const memberNames = rows.map(r => (r.querySelector('.pf-name b')?.textContent || r.querySelector('.pf-name')?.childNodes[0]?.textContent || '').trim().toLowerCase());
        const origLeadClean = (originalLeaderName || '').trim().toLowerCase();

        // 隊長退隊判定：原隊長已消失、或自己莫名被移交成隊長、或隊伍只剩下自己 1 人
        const leaderLeft = (origLeadClean && !memberNames.includes(origLeadClean)) || amILeader || rows.length <= 1;
        if (leaderLeft) {
          console.log('[RO Controller] 🚪 偵測到隊長已退隊，隊員跟隨退出隊伍待命...');
          updateStatus('🚪 [隊員跟隨] 隊長已退隊，跟隨退出隊伍等待下一輪邀請...');
          leaveParty();
          wasInParty = false;
          return true;
        }

        // 隊長在隊伍中，隊員原地待命等待隊長出發
        updateStatus(`🤝 [隊員就緒] 已在隊伍中 (${rows.length}人)，等待隊長啟程出發...`);
        return true;
      } else {
        // 不在隊伍中：一直等待隊長邀請，不做任何其他動作！
        updateStatus('🤝 [隊員待命] 原地待命中，等待隊長發起組隊邀請...');
        return true;
      }
    }

    // ──────────────────────────────────────────
    // 2. 隊長模式 (Leader)
    // ──────────────────────────────────────────
    if (config.partyRole === 'leader') {
      const targetFriends = config.partyInviteFriends || [];
      if (targetFriends.length === 0) {
        // 若未勾選任何成員，回歸正常單人進圖
        return false;
      }

      const timeSinceLobby = lobbyEnteredAt > 0 ? (performance.now() - lobbyEnteredAt) : 0;
      // 剛回大廳前 2.5 秒，預留給遊戲建立連線與渲染
      if (timeSinceLobby < 2500) {
        const sec = Math.max(1, Math.ceil((2500 - timeSinceLobby) / 1000));
        updateStatus(`🏰 返回大廳，等待隊友同步 (${sec} 秒)...`);
        return true;
      }

      // 檢查目前隊伍名單
      const partyFrame = document.getElementById('party-frame');
      const isPartyVisible = partyFrame && !partyFrame.classList.contains('hidden') && partyFrame.style.display !== 'none';
      const memberRows = isPartyVisible ? Array.from(partyFrame.querySelectorAll('.pf-row')) : [];
      const currentMemberNames = memberRows.map(r => {
        return (r.querySelector('.pf-name b')?.textContent ||
                r.querySelector('.pf-name')?.childNodes[0]?.textContent || '').trim().toLowerCase();
      }).filter(Boolean);

      // 找出尚未入隊的勾選成員
      const pendingFriends = targetFriends.filter(name => {
        const clean = name.trim().toLowerCase();
        return !currentMemberNames.includes(clean);
      });

      if (pendingFriends.length > 0) {
        partyAllReadyAt = 0;
        releaseAllMovementKeys();

        const nextFriend = pendingFriends[0];
        // 每隔 3.0 秒向尚未入隊的好友發送邀請
        if (performance.now() - lastInviteSentAt > 3000) {
          lastInviteSentAt = performance.now();
          updateStatus(`💌 [隊長邀請] 正在邀請隊友 [${nextFriend}] 入隊...`);
          showToast(`💌 正在邀請隊友 ${nextFriend}...`, 2000);
          inviteFriend(nextFriend);
        } else {
          updateStatus(`⏳ [隊長待命] 等待隊友 [${pendingFriends.join(', ')}] 入隊...`);
        }
        return true;
      }

      // 勾選好友皆已在隊伍中！檢查全員在同頻道廣場就緒
      const readiness = checkPartyReadiness();
      if (!readiness.ready) {
        partyAllReadyAt = 0;
        releaseAllMovementKeys();
        updateStatus(`⏳ [隊長待命] 隊員已入隊，等待同頻道廣場就緒... ${readiness.reason}`);
        return true;
      }

      // 全員就緒！給予 2.0 秒穩定期防抖
      if (!partyAllReadyAt) {
        partyAllReadyAt = performance.now();
      }
      const readyElapsed = performance.now() - partyAllReadyAt;
      if (readyElapsed < 2000) {
        releaseAllMovementKeys();
        const sec = Math.max(1, Math.ceil((2000 - readyElapsed) / 1000));
        updateStatus(`✨ [隊長就緒] 全員已在廣場就緒！同步緩衝中 (${sec} 秒)...`);
        return true;
      }

      // 全員到齊且在廣場就緒，允許進入出發進圖流程 (handleEnterMap)
      return false;
    }

    return false;
  }
  const handleAutoReParty = handlePartyFlow;

  // ==========================================
  // 🎰 燈籠節活動視窗自動轉扭蛋與動畫跳過 (Festival Auto Gacha)
  // 優先點擊 x9 (data-n="9")，若無則點擊單抽 (data-n="1")，並自動點擊關閉結果視窗
  // ==========================================
  let lastGachaActionAt = 0;

  function handleFestivalGacha() {
    if (!config.autoFestivalGacha) return false;
    const feModal = document.querySelector('.fe-splash') || document.getElementById('festival');
    if (!feModal || feModal.classList.contains('hidden') || feModal.offsetWidth === 0) {
      if (document.body.classList.contains('ro-skip-fe-anim')) {
        document.body.classList.remove('ro-skip-fe-anim');
      }
      return false;
    }

    // 動態掛載/解除跳過動畫類名 (自動扭蛋開啟時一律同步極速跳過動畫)
    const shouldSkipAnim = config.autoFestivalGacha && (config.festivalGachaSkipAnim !== false);
    if (shouldSkipAnim && !document.body.classList.contains('ro-skip-fe-anim')) {
      document.body.classList.add('ro-skip-fe-anim');
    } else if (!shouldSkipAnim && document.body.classList.contains('ro-skip-fe-anim')) {
      document.body.classList.remove('ro-skip-fe-anim');
    }

    const now = performance.now();

    // 1. 若當前處於抽獎結果結算畫面 (#fe-reveal 或 .fe-reveal)，自動點擊關閉
    const feReveal = document.getElementById('fe-reveal') || feModal.querySelector('.fe-reveal');
    if (feReveal && !feReveal.classList.contains('hidden') && feReveal.offsetWidth > 0) {
      if (now - lastGachaActionAt > 150) {
        lastGachaActionAt = now;
        updateStatus('🎰 燈籠節扭蛋開箱完成，關閉展示...');
        feReveal.click();
        const tapEl = feReveal.querySelector('.fe-tap');
        if (tapEl) tapEl.click();
        return true;
      }
      return true;
    }

    // 2. 檢查是否有切換到「扭蛋」分頁 (data-fe="gacha")
    const gachaTabBtn = feModal.querySelector('button[data-fe="gacha"]');
    if (gachaTabBtn && !gachaTabBtn.classList.contains('active')) {
      if (now - lastGachaActionAt > 300) {
        lastGachaActionAt = now;
        updateStatus('🏮 切換至燈籠節【扭蛋】分頁...');
        gachaTabBtn.click();
        return true;
      }
      return true;
    }

    // 3. 掃描所有扭蛋球按鈕 (.gc-ball-btns button)
    // 依順序掃描：節慶扭蛋、白素貞扭蛋、蛇王扭蛋
    // 3. 掃描所有可用扭蛋球按鈕 (.gc-ball-btns button 或 button[data-open])
    // 依順序掃描：節慶扭蛋、白素貞扭蛋、蛇王扭蛋
    const allBtns = Array.from(feModal.querySelectorAll('.gc-ball-btns button, button[data-open]')).filter(btn => !btn.disabled && !btn.classList.contains('hidden') && btn.offsetWidth > 0);
    if (allBtns.length === 0) return false;

    // 優先策略：有 x9 (data-n="9") 就點 x9，沒有則點單個 (data-n="1")
    const btnX9 = allBtns.find(btn => btn.getAttribute('data-n') === '9');
    const targetBtn = btnX9 || allBtns.find(btn => btn.getAttribute('data-n') === '1') || allBtns[0];

    if (targetBtn && (now - lastGachaActionAt > 200)) {
      lastGachaActionAt = now;
      const ballContainer = targetBtn.closest('.gc-ball');
      const ballName = ballContainer?.querySelector('b')?.textContent?.trim() || '扭蛋';
      const drawCount = targetBtn.getAttribute('data-n') || '1';
      updateStatus(`🎰 自動抽取 [${ballName}] ×${drawCount}...`);
      targetBtn.click();
      return true;
    }

    return false;
  }

  function handleEnterMap() {
    if (!config.autoEnterMap) return;
    // 隊員模式下絕對不主動進入地圖 (原地等待隊長帶隊出發)
    if (config.partyEnabled && config.partyRole === 'member') return;
    // 嚴格限制：僅在遊戲大廳狀態執行出發邏輯，若尚未進入大廳（如標題/選角/連線中）絕對不干涉
    if (!document.body.classList.contains('in-lobby')) return;
    const state = detectGameState();
    // 伺服器適配：台版無獨立活動 NPC，洛陽為第 12 關常規遠征關卡；原版則透過活動 NPC 進入
    const isFestivalTarget = !IS_HANS_SERVER && (config.autoFestival || config.targetStage === 'louyang');

    // 0. 大廳安全冷卻與隊友狀態同步檢查 (Lobby Safety Cooldown & Party Readiness)
    if (state === 'LOBBY') {
      const isPartyActive = (config.partyEnabled || config.autoReParty) && wasInParty;
      const timeSinceLobby = performance.now() - lobbyEnteredAt;
      const cooldownMs = isPartyActive ? LOBBY_POST_RUN_COOLDOWN_MS : 2000;
      if (lobbyEnteredAt > 0 && timeSinceLobby < cooldownMs) {
        const waitSec = Math.max(1, Math.ceil((cooldownMs - timeSinceLobby) / 1000));
        updateStatus(isPartyActive ? `🏰 剛返回大廳，等待隊友狀態同步 (剩餘 ${waitSec} 秒)...` : `🏰 剛返回大廳，等待就緒 (${waitSec} 秒)...`);
        showToast(isPartyActive ? `🏰 剛返回大廳，等待隊友同步中 (${waitSec}s)...` : `🏰 剛返回大廳，準備中 (${waitSec}s)...`, 1200);
        return;
      }

      if (config.partyEnabled || config.autoReParty) {
        const partyStatus = checkPartyReadiness();
        // 若在隊伍中且為隊長，但隊友未全數就緒：檢查是否逾時防死迴圈
        if (partyStatus.inParty && partyStatus.isLeader && !partyStatus.ready) {
          releaseAllMovementKeys();
          if (!leaderWaitReadySince) leaderWaitReadySince = performance.now();
          const elapsed = performance.now() - leaderWaitReadySince;
          const waitLimit = config.autoReParty ? SCHEME_A_WAIT_MEMBERS_TIMEOUT_MS : SCHEME_A_NO_REPARTY_SOLO_TIMEOUT_MS;
          if (elapsed < waitLimit) {
            const sec = Math.max(1, Math.ceil((waitLimit - elapsed) / 1000));
            updateStatus(`⏳ [隊長待命] 等待隊友回到廣場... ${partyStatus.reason} (防卡死倒數 ${sec}s)`);
            return;
          } else {
            // 隊友超時未就緒，自動退隊單人出發自救
            console.warn('[RO Controller] 🚨 隊友超過時限未在廣場就緒！退出隊伍單人出發防卡死！');
            updateStatus('🚪 [隊長防卡死] 隊員超時未就緒，退出隊伍單人出發！');
            showToast('⚠️ [隊長防卡死] 隊友超時未就緒，退出隊伍單人出發！', 3500);
            leaveParty();
            wasInParty = false;
            leaderWaitReadySince = 0;
            return;
          }
        }

        // 若在隊伍中但不是隊長，隊員不應主動走向 NPC 開啟地圖，應等待隊長發起
        if (partyStatus.inParty && !partyStatus.isLeader) {
          releaseAllMovementKeys();
          updateStatus('🤝 處於組隊中 (隊員)，等待隊長發起出發...');
          return;
        }
      }
    }    // 1. 燈籠節專屬活動視窗 (Festival Window)
    if (state === 'FESTIVAL_WINDOW') {
      // 🎰 若開啟自動抽扭蛋，優先自動執行轉扭蛋流程；若有抽蛋動作或動畫展示中，嚴禁進入副本
      if (handleFestivalGacha()) {
        return;
      }
      // 防競爭衝突：若開啟自動扭蛋且目前還有扭蛋可抽或正在展示結果，絕對不點擊開始遊戲
      if (config.autoFestivalGacha) {
        const feModal = document.querySelector('.fe-splash:not(.hidden)') || document.querySelector('.fe-splash') || document.getElementById('festival');
        if (feModal) {
          const feReveal = document.getElementById('fe-reveal') || feModal.querySelector('.fe-reveal');
          const isRevealing = feReveal && !feReveal.classList.contains('hidden') && feReveal.offsetWidth > 0;
          const availableGachaBtns = Array.from(feModal.querySelectorAll('.gc-ball-btns button, button[data-open]')).filter(btn => !btn.disabled && !btn.classList.contains('hidden') && btn.offsetWidth > 0);
          if (isRevealing || availableGachaBtns.length > 0) {
            return;
          }
        }
      }
      if (config.partyEnabled || config.autoReParty) {
        const partyStatus = checkPartyReadiness();
        if (partyStatus.inParty && partyStatus.isLeader && !partyStatus.ready) {
          updateStatus(`⏳ [隊長待命] 等待隊友回到廣場... ${partyStatus.reason}`);
          showToast(`⏳ 等待隊友: ${partyStatus.reason}`, 2500);
          return;
        }
        if (partyStatus.inParty && !partyStatus.isLeader) {
          updateStatus('🤝 處於組隊中 (隊員)，等待隊長啟程...');
          return;
        }
      }

      const btnPlay = document.getElementById('festival-play');
      if (btnPlay && !btnPlay.disabled && !btnPlay.classList.contains('hidden')) {
        updateStatus('🏮 燈籠節：點擊啟程前往洛陽大廣場...');
        btnPlay.click();
        config.stats.festivalsEntered = (config.stats.festivalsEntered || 0) + 1;
        saveConfig();
        updateUIStats();
        return;
      }
    }

    // 2. 關卡清單視窗 (Stages Window)
    if (state === 'STAGES_WINDOW') {
      if (config.partyEnabled || config.autoReParty) {
        const partyStatus = checkPartyReadiness();
        if (partyStatus.inParty && partyStatus.isLeader && !partyStatus.ready) {
          updateStatus(`⏳ [隊長待命] 等待隊友回到廣場... ${partyStatus.reason}`);
          showToast(`⏳ 等待隊友: ${partyStatus.reason}`, 2500);
          return;
        }
        if (partyStatus.inParty && !partyStatus.isLeader) {
          updateStatus('🤝 處於組隊中 (隊員)，等待隊長啟程...');
          return;
        }
      }

      const stgGo = document.getElementById('stg-go');
      const stagesList = document.getElementById('stg-list');

      // 台版 HANS 專屬：章節分頁 (#ch-tabs) 與 周目分頁 (#lap-tabs) 自動選取
      if (IS_HANS_SERVER) {
        // A. 章節切換
        if (config.targetChapter && config.targetChapter > 0) {
          const chTab = document.querySelector(`#ch-tabs button[data-chtab="${config.targetChapter}"]`);
          if (chTab && !chTab.classList.contains('primary') && !chTab.classList.contains('active')) {
            if (!chTab.disabled && !chTab.textContent.includes('🔒')) {
              updateStatus(`📖 [台版] 切換至指定章節 [${chTab.textContent.trim()}]...`);
              chTab.click();
              return; // 等待下一幀切換渲染
            }
          }
        }
        // B. 周目切換 (支援自動最新 -1、固定指定 1~N，或維持當前 0)
        const lapTabsContainer = document.getElementById('lap-tabs');
        if (lapTabsContainer) {
          const allLapButtons = Array.from(lapTabsContainer.querySelectorAll('button[data-laptab]'));

          // 動態將遊戲畫面出現的新周目同步進輔助面板選項
          const lapSel = document.getElementById('ro-h-lap');
          if (lapSel) {
            allLapButtons.forEach(btn => {
              const lId = btn.dataset.laptab;
              if (lId && !lapSel.querySelector(`option[value="${lId}"]`)) {
                const newOpt = document.createElement('option');
                newOpt.value = lId;
                newOpt.textContent = `🔄 ${btn.textContent.replace('🔒', '').trim()}`;
                lapSel.appendChild(newOpt);
              }
            });
          }

          if (config.targetLap === -1) {
            // 模式 A：【自動挑戰最新已解鎖周目】(從後往前找最後一個未被鎖定 🔒 的周目按鈕)
            const unlockedTabs = allLapButtons.filter(b => !b.disabled && !b.textContent.includes('🔒') && !b.classList.contains('locked'));
            if (unlockedTabs.length > 0) {
              const highestTab = unlockedTabs[unlockedTabs.length - 1];
              if (!highestTab.classList.contains('primary') && !highestTab.classList.contains('active')) {
                updateStatus(`🚀 [台版] 自動切換至最新解鎖周目: [${highestTab.textContent.trim()}]...`);
                console.log(`[RO Controller] 切換至最新可用周目: [${highestTab.textContent.trim()}] (data-laptab: ${highestTab.dataset.laptab})`);
                highestTab.click();
                return; // 等待下一幀渲染關卡
              }
            }
          } else if (config.targetLap > 0) {
            // 模式 B：【指定固定周目】(例如指定一周目或二周目；若被鎖定則降級使用最新可用周目)
            let lapTab = lapTabsContainer.querySelector(`button[data-laptab="${config.targetLap}"]`);
            if (lapTab && (lapTab.disabled || lapTab.textContent.includes('🔒') || lapTab.classList.contains('locked'))) {
              updateStatus(`⚠️ [台版] 目標周目尚未解鎖，降級切換至可用周目...`);
              const unlockedTabs = allLapButtons.filter(b => !b.disabled && !b.textContent.includes('🔒') && !b.classList.contains('locked'));
              lapTab = unlockedTabs.length > 0 ? unlockedTabs[unlockedTabs.length - 1] : null;
            }
            if (lapTab && !lapTab.classList.contains('primary') && !lapTab.classList.contains('active')) {
              updateStatus(`🔄 [台版] 切換至目標周目 [${lapTab.textContent.trim()}]...`);
              lapTab.click();
              return; // 等待下一幀切換渲染
            }
          }
          // 模式 C：config.targetLap === 0 (維持遊戲當前已選周目，不主動點擊切換)
        }
      }

      // 檢查是否需要指定特定關卡 (非燈籠節且非 auto)
      if (!isFestivalTarget && config.targetStage && config.targetStage !== 'auto') {
        const targetCfg = STAGES_CONFIG.find(s => s.id === config.targetStage);
        if (targetCfg && targetCfg.index >= 0) {
          // 精準獲取卡片：優先利用原生 data-i 屬性
          let targetCard = stagesList ? stagesList.querySelector(`.stg-card[data-i="${targetCfg.index}"]`) : null;

          // 備用匹配：若原生屬性未命中，透過關卡關鍵字比對
          if (!targetCard && stagesList) {
            const allCards = Array.from(stagesList.querySelectorAll('.stg-card'));
            const stageKeywords = {
              prontera: ['prontera', 'campos', '原野'],
              sewer: ['sewer', 'alcantarillas', '下水道', '地下水道'],
              sunken: ['sunken', 'barco', '沉船', '失事輪'],
              byalan: ['byalan', 'izlude', '柏亞蘭', '柏伊亞嵐'],
              payon: ['bosque de payon', 'payon forest', '斐揚森林'],
              payon_cave: ['cueva de payon', 'payon cave', '斐揚洞穴', 'payon'],
              geffen: ['geffen', 'campos de geffen', 'geffen fields', '吉芬原野', '吉芬'],
              goblin_camp: ['goblin_camp', 'campamento goblin', 'goblin camp', '哥布靈營地', '哥布林營地'],
              goblin_throne: ['goblin_throne', 'trono goblin', 'goblin throne', '哥布靈王座', '哥布林王座'],
              prt_castle: ['castillo', 'castle', '城堡', '普隆德拉城'],
              orcs: ['orcs', 'orca', '獸人', 'aldea orca'],
              pyramid: ['pyramid', 'pirámides', 'morroc', '金字塔', '夢羅克'],
              maze: ['maze', 'laberinto', '迷宮'],
              xmas: ['xmas', 'navidad', '聖誕'],
              louyang: ['louyang', 'faroles', '燈籠', '洛陽', '燈會', '元宵'],
              c2_gef: ['geffen', 'mazmorra', '吉芬'],
              c2_clock: ['reloj', 'clock', '時計塔', '鐘樓'],
              c2_abyss: ['abyss', 'abismo', '深淵'],
              c2_glast: ['glast', 'monasterio', '修道院', '古城', '克雷斯特漢姆'],
              c2_nif: ['nif', 'niflheim', '尼芙菲姆', '尼夫海姆']
            };
            const kws = stageKeywords[targetCfg.id] || [];
            targetCard = allCards.find(c => {
              const text = (c.textContent || '').toLowerCase();
              return kws.some(k => text.includes(k));
            }) || allCards[targetCfg.index];
          }

          if (targetCard) {
            const isLocked = targetCard.classList.contains('locked') || targetCard.classList.contains('soon');
            if (isLocked) {
              const allCards = stagesList ? Array.from(stagesList.querySelectorAll('.stg-card')) : [];
              const fallbackCard = allCards.find(c => c.classList.contains('open') && !c.classList.contains('locked') && !c.classList.contains('soon'))
                || [...allCards].reverse().find(c => !c.classList.contains('locked') && !c.classList.contains('soon'));
              if (fallbackCard && !fallbackCard.classList.contains('sel')) {
                updateStatus(`⚠️ 指定關卡 [${targetCfg.name}] 尚未解鎖，自動切換至最新可用關卡...`);
                fallbackCard.click();
                fallbackCard.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
                return;
              }
              updateStatus(`⚠️ 指定關卡 [${targetCfg.name}] 尚未解鎖，將使用當前可用關卡...`);
            } else {
              const isSelected = targetCard.classList.contains('sel');
              if (!isSelected) {
                updateStatus(`🗺️ 正在切換選取指定關卡: [${targetCfg.name}]...`);
                console.log(`[RO Controller] 點選目標關卡卡片: ${targetCfg.name} (index: ${targetCfg.index})`);
                try {
                  targetCard.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                } catch (e) {}
                targetCard.click();
                targetCard.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

                // 關鍵：等待遊戲切換並渲染 sel 樣式，避免在同一幀立即點擊啟程
                return;
              }
            }
          }
        }
      }

      // 出發前保護：無論是否為 auto 模式，若當前選中關卡為未解鎖 (.locked/.soon) 或無選中，自動改選開放中/已解鎖關卡
      if (stagesList) {
        const currentSel = stagesList.querySelector('.stg-card.sel');
        if (!currentSel || currentSel.classList.contains('locked') || currentSel.classList.contains('soon')) {
          const allCards = Array.from(stagesList.querySelectorAll('.stg-card'));
          const validCard = allCards.find(c => c.classList.contains('open') && !c.classList.contains('locked') && !c.classList.contains('soon'))
            || [...allCards].reverse().find(c => !c.classList.contains('locked') && !c.classList.contains('soon'));
          if (validCard && validCard !== currentSel) {
            updateStatus('🗺️ 偵測到當前關卡未解鎖，自動切換至開放中關卡...');
            try { validCard.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
            validCard.click();
            validCard.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            return;
          }
        }
      }

      if (stgGo && !stgGo.disabled && !stgGo.classList.contains('hidden')) {
        updateStatus('🗺️ 關卡已確認，點擊啟程 (Partir)...');
        stgGo.click();
        return;
      }
    }

    // 2.1 圖書館 (Wiki) 視窗誤開防呆關閉
    if (state === 'WIKI_WINDOW') {
      const closeBtn = document.getElementById('wk-close') || document.querySelector('#wiki .close');
      if (closeBtn) {
        updateStatus('⚠️ 關閉圖書館視窗，準備導航...');
        closeBtn.click();
      } else {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
      }
      return;
    }

    // 3. 難度 / 升級方式 / 出發確認視窗 (NPC Dialog)
    if (state === 'NPC_DIALOG') {
      const dialog = document.getElementById('npc-dialog') ||
                     document.querySelector('.npc-window:not(.hidden)') ||
                     document.querySelector('.ro-window.npc-window:not(.hidden)');
      if (!dialog || dialog.classList.contains('hidden')) return;

      const dialogFullText = (dialog.textContent || '').toLowerCase();
      const optionsBtns = Array.from(dialog.querySelectorAll('#npc-options button'));

      // 3.1 優先檢查是否為上一局殘留的「未完成進度 (Partida a medias)」
      const isMidRunDialog = dialogFullText.includes('partida a medias') ||
                             dialogFullText.includes('dejaste una partida') ||
                             dialogFullText.includes('未完成') ||
                             dialogFullText.includes('繼續遊戲');
      if (isMidRunDialog) {
        if (config.autoResume) {
          const resumeBtn = dialog.querySelector('#npc-options button.primary') ||
                            optionsBtns.find(b => {
                              const t = (b.textContent || '').toLowerCase();
                              return t.includes('seguir') || t.includes('繼續') || t.includes('resume');
                            });
          if (resumeBtn) {
            updateStatus('🔄 偵測到上一局未完成進度，自動點擊續玩 (Seguir)...');
            resumeBtn.click();
            config.stats.resumes++;
            saveConfig();
            updateUIStats();
            return;
          }
        } else {
          // 若不續玩，點擊 Descartar (放棄殘留舊局)，點擊後遊戲會立刻正常接續開啟新副本
          const discardBtn = optionsBtns.find(b => {
            const t = (b.textContent || '').toLowerCase();
            return t.includes('descartar') || t.includes('放棄') || t.includes('結算');
          });
          if (discardBtn) {
            updateStatus('🗑️ 放棄上一局殘留進度 (Descartar)，準備進入新副本...');
            discardBtn.click();
            return;
          }
        }
      }

      // 3.1.5 檢查是否為退出隊伍確認視窗 (¿Salir del grupo?)
      const isLeaveConfirmDialog = (dialogFullText.includes('salir del grupo') || dialogFullText.includes('¿salir') || (dialogFullText.includes('grupo') && dialogFullText.includes('salir'))) &&
                                   !dialogFullText.includes('quiere salir con el grupo');
      if (isLeaveConfirmDialog && (config.autoReParty || isLeavingParty || config.partyRole === 'member')) {
        const confirmBtn = dialog.querySelector('#npc-options button.primary') ||
                           optionsBtns.find(b => (b.textContent || '').toLowerCase().includes('salir'));
        if (confirmBtn) {
          updateStatus('🚪 自動確認退出隊伍 (退隊重組)...');
          confirmBtn.click();
          return;
        }
      }

      // 3.2 檢查是否為組隊出發提示對話框 (例如隊員尚未就緒或條件不符: "No todo el grupo..." / "Vale")
      const isPartyAlert = dialogFullText.includes('grupo') &&
                           (dialogFullText.includes('no todo el grupo') ||
                            dialogFullText.includes('elige el líder') ||
                            dialogFullText.includes('no puedes ir') ||
                            dialogFullText.includes('plaza') ||
                            dialogFullText.includes('廣場') ||
                            dialogFullText.includes('todos tienen que estar') ||
                            dialogFullText.includes('todos deben estar') ||
                            dialogFullText.includes('fuera de la plaza'));
      if (isPartyAlert) {
        const okBtn = dialog.querySelector('#npc-options button.primary') ||
                      optionsBtns.find(b => {
                        const t = (b.textContent || '').toLowerCase();
                        return t.includes('vale') || t.includes('ok') || t.includes('確定') || t.includes('明白');
                      });
        if (okBtn) {
          updateStatus('⏳ 組隊隊員尚未全數在廣場就緒，等待隊友中...');
          showToast('⏳ 隊員尚未全數在廣場就緒，等待隊友回到廣場...', 3000);
          okBtn.click();
          return;
        }
      }

      // 3.2.0 自動確認通關劇情「未完待續……」彈窗 (點擊「接受」)
      // 例如通關迷宮森林後跳出「你已抵達冒險的終點……暫時是這樣。你的故事很快就會繼續」，必須自動點擊「接受」
      const npcTitleText = (dialog.querySelector('#npc-name')?.textContent || dialog.querySelector('.npc-title')?.textContent || '').trim();
      const isContinuanceDialog = npcTitleText.includes('未完待續') ||
                                  dialogFullText.includes('抵達冒險的終點') ||
                                  dialogFullText.includes('故事很快就會繼續') ||
                                  dialogFullText.includes('continuará') ||
                                  dialogFullText.includes('to be continued');
      if (isContinuanceDialog) {
        const acceptBtn = dialog.querySelector('#npc-options button.primary') ||
          Array.from(dialog.querySelectorAll('#npc-options button')).find(b => {
            const t = (b.textContent || '').toLowerCase();
            return t.includes('接受') || t.includes('accept') || t.includes('aceptar') || t.includes('vale');
          });
        if (acceptBtn) {
          updateStatus('📜 偵測到章節結尾「未完待續」劇情彈窗，自動點擊「接受」...');
          showToast('📜 自動接受章節通關劇情 (通關成功 +1)...', 2000);
          // 🏆 關鍵：章節終點通關直接結算為勝利，杜絕回到大廳被誤扣為中斷！
          if (isCurrentRunActive) {
            isCurrentRunActive = false;
            config.stats.victories = (config.stats.victories || 0) + 1;
            saveConfig();
            updateUIStats();
            console.log('[RO Controller] 🎉 章節劇情彈窗判定：通關成功 (未完待續)，累計通關次數: ' + config.stats.victories);
          }
          acceptBtn.click();
          return;
        }
      }

      // 3.2.5 台版 HANS 專屬：自動確認「高難度提醒」彈窗 (點擊「✔ 入場」/ ✔ Enter)
      // 注意：此視窗在調高難度按「前往野外」或「向隊伍提議」後由遊戲 RO_PERF.gate() 彈出，
      // 內容為「此難度可能造成手機或電腦卡頓...」，標題為「高難度提醒」，
      // 必須在 isDepartureDialog 之前優先截獲處理，否則會因視窗內無 .diff 元素而被當成無關 NPC 關閉！
      if (IS_HANS_SERVER) {
        const dialogTitle = (dialog.querySelector('#npc-title')?.textContent || dialog.querySelector('.npc-title')?.textContent || '').trim();
        const dialogText = (dialog.textContent || '').toLowerCase();
        const isHighDiffWarn = dialogTitle.includes('高難度提醒') ||
                               dialogTitle.includes('High difficulty') ||
                               dialogTitle.includes('Dificultad alta') ||
                               dialogText.includes('此難度可能造成') ||
                               dialogText.includes('高難度提醒') ||
                               (dialogText.includes('卡頓') && dialogText.includes('效能模式'));
        if (isHighDiffWarn) {
          const enterBtn = dialog.querySelector('#npc-options button.primary') ||
            Array.from(dialog.querySelectorAll('#npc-options button')).find(b => {
              const t = (b.textContent || '').toLowerCase();
              return t.includes('入場') || t.includes('enter') || t.includes('entrar') || t.includes('✔');
            });
          if (enterBtn) {
            updateStatus('⚠️ [台版] 偵測到高難度提醒彈窗，自動點擊「✔ 入場」...');
            showToast('⚡ [台版] 自動確認高難度提醒，進入地圖...', 2000);
            enterBtn.click();
            return;
          }
        }
      }

      // 3.3 判斷是否為關卡/活動出發對話框 (包含 .diff、[data-bank]、.diff-bank 或洛陽升級方式 Subidas、出發關鍵字)
      const isDepartureDialog = Boolean(
        dialog.querySelector('.diff') ||
        dialog.querySelector('[data-bank]') ||
        dialog.querySelector('.diff-bank') ||
        dialogFullText.includes('subidas') ||
        dialogFullText.includes('dificultad') ||
        dialogFullText.includes('louyang') ||
        dialogFullText.includes('festival') ||
        dialogFullText.includes('ir al campo') ||
        dialogFullText.includes('proponer al grupo') ||
        dialogFullText.includes('partir') ||
        dialogFullText.includes('高難度')
      );

      if (!isDepartureDialog) {
        // 非出發視窗（如誤點其他 NPC），點擊取消或關閉
        const cancelBtn = dialog.querySelector('#npc-options button:not(.primary)') ||
          optionsBtns.find(b => {
            const txt = (b.textContent || '').toLowerCase();
            return txt.includes('取消') || txt.includes('cancel') || txt.includes('vale') || txt.includes('關閉');
          });
        if (cancelBtn) {
          updateStatus('⚠️ 關閉非目標 NPC 對話框...');
          cancelBtn.click();
        } else {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
        }
        return;
      }

      // 1. 模式切換: data-easy="0" (正常) vs data-easy="1" (簡單)
      const targetEasyVal = config.departureMode === 'easy' ? '1' : '0';
      const easyBtn = document.querySelector(`#npc-dialog [data-easy="${targetEasyVal}"]`) ||
                      document.querySelector(`[data-easy="${targetEasyVal}"]`);
      if (easyBtn && !easyBtn.classList.contains('active')) {
        easyBtn.click();
      }

      // 1.1 進場倍速切換: data-speed="1" / "2" / "3" (預設 x3)
      const targetSpeedVal = String(config.departureSpeed || 3);
      const speedBtn = document.querySelector(`#npc-dialog [data-speed="${targetSpeedVal}"]`) ||
                       document.querySelector(`[data-speed="${targetSpeedVal}"]`);
      if (speedBtn && !speedBtn.classList.contains('active')) {
        speedBtn.click();
      }

      // 1.2 升級方式切換: data-bank="0" (立即升級) vs data-bank="1" (累積升級)
      const targetBankVal = isAnyAccumulateMode() ? '1' : '0';
      const bankBtn = document.querySelector(`#npc-dialog [data-bank="${targetBankVal}"]`) ||
                      document.querySelector(`[data-bank="${targetBankVal}"]`);
      if (bankBtn && !bankBtn.classList.contains('active')) {
        bankBtn.click();
      }

      // 2. 自訂難度拖曳同步與進階挑戰詞綴 (若開啟自訂難度)
      if (config.customDiffEnabled && config.difficulty) {
        // 國際版: count/damage/hp/speed/events；台版 HANS 額外多 tier (刷關等級)
        const diffKeys = IS_HANS_SERVER
          ? ['count', 'damage', 'hp', 'speed', 'events', 'tier']
          : ['count', 'damage', 'hp', 'speed', 'events'];
        for (const key of diffKeys) {
          const inputEl = document.querySelector(`#npc-text .diff input[data-key="${key}"]`);
          if (inputEl && config.difficulty[key] !== undefined) {
            const targetVal = String(config.difficulty[key]);
            if (inputEl.value !== targetVal) {
              inputEl.value = targetVal;
              inputEl.dispatchEvent(new Event('input', { bubbles: true }));
            }
          }
        }

        // 國際版 T3 進階挑戰詞綴 (更強首領、復仇、薩滿圖騰、薩滿施法者)
        if (!IS_HANS_SERVER) {
          const t3Keys = ['bossUp', 'revenge', 'totem', 'caster'];
          for (const key of t3Keys) {
            const cbEl = document.querySelector(`#npc-text .diff input[data-t3="${key}"]`);
            if (cbEl && !cbEl.disabled) {
              const shouldCheck = !!config.difficulty[key];
              if (cbEl.checked !== shouldCheck) {
                cbEl.checked = shouldCheck;
                cbEl.dispatchEvent(new Event('change', { bubbles: true }));
                cbEl.dispatchEvent(new Event('input', { bubbles: true }));
              }
            }
          }
        }
      }

      // 3. 出發確認 (包含單人 Ir al campo / 組隊 Proponer al grupo)
      const primaryBtn = document.querySelector('#npc-options button.primary');
      if (primaryBtn && !primaryBtn.classList.contains('hidden')) {
        const btnText = (primaryBtn.textContent || '').toLowerCase();
        if (config.partyEnabled || config.autoReParty) {
          const partyStatus = checkPartyReadiness();

          // 防呆保護：若當前確實在隊伍中，但出發按鈕仍顯示單人 (Ir al campo)，
          // 說明隊伍 WebSocket 尚未向此視窗同步，嚴禁點擊，防止隊長一人進入拋棄隊友！
          if (partyStatus.inParty && (btnText.includes('campo') || btnText.includes('單人'))) {
            updateStatus('⚠️ 偵測到組隊中，但出發按鈕仍顯示單人 (Ir al campo)，等待隊伍刷新提議...');
            showToast('⚠️ 等待隊伍狀態同步 (防止誤進單人)...', 2000);
            return;
          }
          if (partyStatus.inParty && partyStatus.isLeader && !partyStatus.ready) {
            updateStatus(`⏳ [隊長待命] 等待隊友回到廣場... ${partyStatus.reason}`);
            showToast(`⏳ 等待隊友就緒: ${partyStatus.reason}`, 2500);
            return;
          }
        }

        updateStatus('⚙️ 出發確認：點擊確認進入地圖...');
        primaryBtn.click();
        primaryBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        primaryBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
        saveConfig();
        updateUIStats();
        return;
      }
    }

    // 4. 普隆德拉大廳 (Lobby)
    if (state === 'LOBBY') {
      const prompt = document.getElementById('lobby-prompt');
      const promptText = (prompt?.textContent || '').toLowerCase();

      if (isFestivalTarget) {
        // 目標：燈籠節活動 (活動角色『節慶主持人』)
        // 1. 若已經在節慶主持人身邊 (Prompt 出現)，立即對話進入活動視窗
        if (prompt && !prompt.classList.contains('hidden') && isFestivalPrompt(promptText)) {
          updateStatus('🏮 大廳：抵達節慶主持人，開啟活動視窗...');
          prompt.click();
          window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
          releaseAllMovementKeys();
          festivalNavPhase = 0;
          navStepCount = 0;
          return;
        }

        // 2. 若誤碰遠征隊長座標 (141, 378)，說明已在東南方，略過前半段橫移，轉入最後橫移
        if (prompt && !prompt.classList.contains('hidden') && isCaptainPrompt(promptText)) {
          if (festivalNavPhase < 2) {
            festivalNavPhase = 2;
            navStepCount = 6; // 已經過半，再橫走幾步即北上
          }
        }

        // 3. 若靠圖書館太近，主動往東南 (D+S) 走脫離左下角圖書館
        if (prompt && !prompt.classList.contains('hidden') && isLibrarianPrompt(promptText)) {
          if (!isWalkingToNpc) {
            isWalkingToNpc = true;
            festivalNavPhase = 1;
            navStepCount = 0;
            updateStatus('📚 大廳：遠離圖書館，前往節慶主持人...');
            pressMoveKeys([{ key: 'd', code: 'KeyD' }, { key: 's', code: 'KeyS' }], 450, () => {
              isWalkingToNpc = false;
            });
          }
          return;
        }

        // 4. 普隆德拉廣場絕對避水池航點導航 (玩家實測黃金安全路徑：下1 -> 右11 -> 上7)
        if (festivalNavPhase === 0) {
          festivalNavPhase = 1;
          navStepCount = 0;
        }

        // 階段 1【下 1】：從重生點向下退 1 步 (純按 S，280ms)
        // 目的：徹底拉開與水池南緣之垂直距離，杜絕任何往上碰撞
        if (festivalNavPhase === 1) {
          if (!isWalkingToNpc) {
            isWalkingToNpc = true;
            navStepCount++;
            updateStatus('🏮 大廳：[避水池 1/3] 向下退開水池南緣 (下1)...');
            pressMoveKeys([{ key: 's', code: 'KeyS' }], 280, () => {
              isWalkingToNpc = false;
              festivalNavPhase = 2;
              navStepCount = 0;
            });
          }
          return;
        }

        // 階段 2【右 11】：純向右大步橫移 (純按 D，11 步，每步 320ms)
        // 目的：沿著水池南側平原筆直向東滑翔，徹底將水池甩在左側身後，到達東側開闊大道！
        // ⚠️ 嚴禁按任何 W 鍵，保持水平向東
        if (festivalNavPhase === 2) {
          if (!isWalkingToNpc) {
            isWalkingToNpc = true;
            navStepCount++;
            updateStatus(`🏮 大廳：[避水池 2/3] 水平向右大步橫移繞過水池... (${navStepCount}/11)`);
            pressMoveKeys([{ key: 'd', code: 'KeyD' }], 320, () => {
              isWalkingToNpc = false;
              if (navStepCount >= 11) {
                festivalNavPhase = 3;
                navStepCount = 0;
              }
            });
          }
          return;
        }

        // 階段 3【上 7】：水池已完全在左側身後，前方全為開闊大道，向正北直奔節慶主持人 (純按 W，7~8 步)！
        if (festivalNavPhase === 3) {
          // 進入開闊直道後，同時啟動 NPC 視覺引導吸附
          const festLabel = findNpcLabel('festival');
          if (festLabel) {
            clickOnNpc(festLabel);
          }

          if (!isWalkingToNpc) {
            isWalkingToNpc = true;
            navStepCount++;
            updateStatus(`🏮 大廳：[避水池 3/3] 正北開闊大道直奔節慶主持人... (${navStepCount}/8)`);
            pressMoveKeys([{ key: 'w', code: 'KeyW' }], 340, () => {
              isWalkingToNpc = false;
              if (navStepCount >= 8) {
                // 超過 8 步若仍未抵達，重設階段重新繞行校準
                festivalNavPhase = 1;
                navStepCount = 0;
              }
            });
          }
          return;
        }
      } else {
        // 目標：一般關卡 (尋找遠征隊長)
        // 1. 若確實是在遠征隊長身邊，點擊對話
        if (prompt && !prompt.classList.contains('hidden') && isCaptainPrompt(promptText)) {
          updateStatus('🏰 大廳：與遠征隊長對話...');
          prompt.click();
          window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
          releaseAllMovementKeys();
          return;
        }

        // 2. 智慧 NPC 視覺偵測與遊戲原生 A* 點擊尋路
        const captLabel = findNpcLabel('captain');
        if (captLabel) {
          clickOnNpc(captLabel);
        }

        // 3. 若靠圖書館太近，主動往右上 (D+W) 走脫離圖書館區域
        if (prompt && !prompt.classList.contains('hidden') && isLibrarianPrompt(promptText)) {
          if (!isWalkingToNpc) {
            isWalkingToNpc = true;
            updateStatus('📚 大廳：遠離圖書館，前往遠征隊長...');
            pressMoveKeys([{ key: 'd', code: 'KeyD' }, { key: 'w', code: 'KeyW' }], 500, () => {
              isWalkingToNpc = false;
            });
          }
          return;
        }

        // 4. 正常走向遠征隊長 (D+S 向右下)
        if (!isWalkingToNpc) {
          isWalkingToNpc = true;
          updateStatus('🏰 大廳：走向遠征隊長...');
          pressMoveKeys([{ key: 'd', code: 'KeyD' }, { key: 's', code: 'KeyS' }], 350, () => {
            isWalkingToNpc = false;
          });
        }
      }
    }
  }

  // 🛡️ 判斷使用者當前是否正在與助手懸浮面板或設定彈窗互動 (懸停、聚焦、下拉選單展開等)
  function isUserInteractingWithHelper() {
    try {
      const activeEl = document.activeElement;
      // 1. 若當前焦點位於 select、input 或任意助手元件內部，代表使用者正在輸入或選取
      if (activeEl && (activeEl.tagName === 'SELECT' || activeEl.tagName === 'INPUT' || activeEl.closest('#ro-helper-panel, [id^="ro-helper-"]'))) {
        return true;
      }
      // 2. 檢查懸浮面板與各彈窗是否處於 hover 或 focus-within 狀態
      const helperRoots = document.querySelectorAll('#ro-helper-panel, [id^="ro-helper-"]');
      for (const el of helperRoots) {
        if (!el || el.style.display === 'none') continue;
        if (el.matches(':hover') || el.matches(':focus-within')) {
          return true;
        }
      }
    } catch (e) {}
    return false;
  }

  // 自動偵測遊戲內當前職業
  function detectPlayerJob() {
    const hudSmall = document.querySelector('#hud-name small')?.textContent?.toLowerCase() || '';
    if (!hudSmall) return;
    const jobKeyMap = {
      // 優先比對二轉進階職業 (長詞與二轉關鍵字優先，避免被基礎職業誤攔截)
      '騎士': 'knight', 'knight': 'knight', 'caballero': 'knight',
      '十字軍': 'crusader', 'crusader': 'crusader', 'cruzado': 'crusader',
      '巫師': 'wizard', 'wizard': 'wizard', '超魔導': 'wizard',
      '賢者': 'sage', 'sage': 'sage', 'sabio': 'sage', '智者': 'sage',
      '獵人': 'hunter', 'hunter': 'hunter', 'cazador': 'hunter',
      '吟遊': 'bard', 'bard': 'bard', '舞者': 'bard', '舞孃': 'bard', 'dancer': 'bard',
      '祭司': 'priest', 'priest': 'priest', 'sacerdote': 'priest', '牧師': 'priest',
      '武僧': 'monk', 'monk': 'monk', 'monje': 'monk', '武道家': 'monk',
      '刺客': 'assassin', 'assassin': 'assassin', 'asesino': 'assassin',
      '流氓': 'rogue', 'rogue': 'rogue', 'pícaro': 'rogue',
      '鐵匠': 'blacksmith', 'blacksmith': 'blacksmith', 'herrero': 'blacksmith',
      '鍊金': 'alchemist', 'alchemist': 'alchemist', 'alquimista': 'alchemist',
      '拳聖': 'star_gladiator', 'star_gladiator': 'star_gladiator',
      '悟靈士': 'soul_linker', 'soul_linker': 'soul_linker',
      // 一轉基礎職業
      '劍士': 'swordsman', 'espadachín': 'swordsman', 'swordsman': 'swordsman',
      '法師': 'mage', '魔法師': 'mage', 'mago': 'mage', 'mage': 'mage',
      '弓箭手': 'archer', 'arquero': 'archer', 'archer': 'archer',
      '服事': 'acolyte', 'acólito': 'acolyte', 'acolyte': 'acolyte',
      '盜賊': 'thief', 'ladrón': 'thief', 'thief': 'thief',
      '商人': 'merchant', 'mercader': 'merchant', 'merchant': 'merchant',
      '跆拳': 'taekwon', 'taekwon': 'taekwon',
      '忍者': 'ninja', 'ninja': 'ninja',
      '槍手': 'gunslinger', '神槍手': 'gunslinger', 'gunslinger': 'gunslinger'
    };
    for (const [k, v] of Object.entries(jobKeyMap)) {
      if (hudSmall.includes(k)) {
        if (config.selectedJob !== v) {
          config.selectedJob = v;
          const jobCurrTitle = document.getElementById('ro-h-job-curr-title');
          if (jobCurrTitle) {
            const jInfo = JOB_DATABASE[v];
            jobCurrTitle.textContent = `${jInfo?.icon || '🎭'} ${jInfo?.name || v}`;
          }
          saveConfig();
          // 若使用者當前正在與控制面板或下拉選單互動 (activeElement 在 panel 內或 hover/focus)，避免強制調用 renderJobSkills 重構 DOM 打斷下拉選單
          if (!isUserInteractingWithHelper()) {
            renderJobSkills();
          }
        }
        break;
      }
    }
  }

  // 普通攻擊 (含普攻、Basic Attack、武器普攻如「攻擊：雙手長矛」、攻擊:屬性附加 等各類衍生詞) 精確識別器
  function isBasicAttackCard(cardText, cardName, cardEl = null) {
    const rawName = (cardName || '').trim();
    const rawText = (cardText || '').trim();
    const lowerName = rawName.toLowerCase();
    const lowerText = rawText.toLowerCase();

    // 0. 若傳入 DOM 元素，精準提取 sub、lines、badge 等特定區塊以提高命中率
    let subText = '';
    let linesText = '';
    if (cardEl && typeof cardEl.querySelector === 'function') {
      subText = (cardEl.querySelector('.pk-sub')?.textContent || '').trim().toLowerCase();
      linesText = (cardEl.querySelector('.pk-lines')?.textContent || '').trim().toLowerCase();
    }

    const fullCombined = (lowerName + ' ' + lowerText + ' ' + subText + ' ' + linesText).trim();

    // 排除特定非普攻獨立技能 (名稱含有「攻擊」但實為獨立主動技能者)
    const NON_BASIC_ATTACK_SKILLS = [
      '金錢攻擊', 'mammonite',
      '聖十字攻擊', 'holy cross',
      '投擲長矛攻擊', 'spear boomerang',
      '騎乘攻擊', 'brandish spear',
      '衝鋒攻擊', 'charge attack',
      '連刺攻擊', 'pierce',
      '手推車攻擊', 'cart revolution',
      '火柱攻擊', 'fire pillar',
      '強酸攻擊', 'acid terror',
      '無視體型攻擊', 'weapon perfection',
      '散彈射擊', 'spread attack',
      '背刺', '音速投擲', '心靈震波'
    ];
    const cleanNameForExclude = lowerName.replace(/\bdeity\b|神祇|deidad/gi, '').trim();
    const nameAndSubForWeapon = (cleanNameForExclude + ' ' + subText).trim();
    if (NON_BASIC_ATTACK_SKILLS.some(k => cleanNameForExclude.includes(k) || lowerName.includes(k))) {
      return false;
    }

    // 1. 名稱或副標題明確包含普通攻擊 / 普攻關鍵詞 (中/英/西)，不掃描技能效果敘述 (.pk-lines) 避免誤判其他技能
    if (nameAndSubForWeapon.includes('普通攻擊') || nameAndSubForWeapon.includes('普攻') || nameAndSubForWeapon.includes('基本攻擊') ||
        nameAndSubForWeapon.includes('basic attack') || nameAndSubForWeapon.includes('normal attack') ||
        nameAndSubForWeapon.includes('ataque básico') || nameAndSubForWeapon.includes('ataque basico') ||
        nameAndSubForWeapon.includes('ataque normal') || nameAndSubForWeapon.includes('ataques básicos') ||
        nameAndSubForWeapon.includes('ataques basicos')) {
      return true;
    }

    // 2. 武器庫普攻關鍵字正則 (涵蓋雙手長矛、單手長矛、長矛、雙手劍、單手劍、短劍、弓、鈍器、斧、拳套、法杖、書、樂器、鞭子、拳刃、槍械等)
    const WEAPON_REG = '(?:雙手長矛|單手長矛|長矛|雙手劍|單手劍|短劍|弓|鈍器|斧|雙手斧|單手斧|拳套|法杖|魔杖|書|魔導書|樂器|鞭子|拳刃|槍械|手槍|左輪|步槍|散彈槍|格林機槍|榴彈槍|屬性附加|貫穿|連擊|two-handed spear|spear|lanza|two-handed sword|sword|espada|dagger|daga|bow|arco|mace|maza|axe|hacha|katar|knuckle|staff|baston|infusion|infusión)';

    // 2.1 武器普攻精準模式 A：「攻擊/Attack/Ataque」後接符號或直接接武器名稱 (例如「攻擊：雙手長矛」、「攻擊:雙手長矛」、「攻擊 雙手長矛」、「攻擊(雙手長矛)」、「攻擊【雙手長矛】」)
    const pAttackWeapon = new RegExp('(?:攻擊|attack|ataque)[\\s:：·\\-\\—–\\/\\[\\]\\(\\)（）【】「」『』|~_]*' + WEAPON_REG, 'i');
    if (pAttackWeapon.test(nameAndSubForWeapon)) {
      return true;
    }

    // 2.2 武器普攻精準模式 B：武器名稱後接「攻擊/普攻/Attack/Ataque」(例如「雙手長矛攻擊」、「雙手長矛：攻擊」、「長矛普攻」)
    const pWeaponAttack = new RegExp(WEAPON_REG + '[\\s:：·\\-\\—–\\/\\[\\]\\(\\)（）【】「」『』|~_]*(?:攻擊|普攻|attack|ataque)(?![力速度範圍百分比])', 'i');
    if (pWeaponAttack.test(nameAndSubForWeapon)) {
      return true;
    }

    // 3. 通用前綴模式：僅比對卡片名稱本體開頭之「攻擊：」「攻擊:」「Attack:」「Ataque:」等格式，防止主動技能結尾的「...攻擊 Deity」誤判
    const pAttackPrefix = /^(?:\[|【|「)?(?:攻擊|attack|ataque)[\s:：·\-\—–\/\]\)】」|~_]+/i;
    const matchPrefix = pAttackPrefix.exec(cleanNameForExclude);
    if (matchPrefix) {
      // 檢查緊接在攻擊符號後面的內容，若非純數值加成詞（力/速度/範圍/百分比/+數字），即判定為普攻卡
      const afterStr = cleanNameForExclude.slice(matchPrefix.index + matchPrefix[0].length).trim();
      if (!/^(?:\+|\d|力|速度|範圍|百分比|增加|提升|加成)/.test(afterStr)) {
        return true;
      }
    }

    // 4. 卡片名稱或副標題純為「攻擊」或「Attack」或「Ataque」
    if (lowerName === '攻擊' || lowerName === 'attack' || lowerName === 'ataque' ||
        subText === '攻擊' || subText === 'attack' || subText === 'ataque') {
      return true;
    }

    // 5. 特徵普攻專有詞綴：屬性附加 (Infusion)
    if (fullCombined.includes('屬性附加') || fullCombined.includes('infusión') || fullCombined.includes('infusion')) {
      return true;
    }

    return false;
  }

  // 技能卡片升級詞綴計分函式 (比對 targets, cooldown, damage, count, area 等)
  function getCardAffixScore(cardText, cardName) {
    if (!config.preferredAffixes || config.preferredAffixes.length === 0) return 0;
    const text = ((cardName || '') + ' ' + (cardText || '')).toLowerCase();
    let score = 0;

    config.preferredAffixes.forEach((affixId, idx) => {
      const def = AFFIX_DEFINITIONS.find(a => a.id === affixId);
      if (!def) return;
      if (def.keywords.some(kw => text.includes(kw.toLowerCase()))) {
        // 第一順位詞綴加 800 分，第二加 500 分，第三加 300 分，其餘加 200 分
        const weight = idx === 0 ? 800 : idx === 1 ? 500 : idx === 2 ? 300 : 200;
        score += weight;
      }
    });

    return score;
  }

  /**
   * 卡片身分精確解析器 (解析技能本體、副標題、詞綴，並精準識別法師「永恆之霜/冰霜持續」克隆卡)
   */
  function getCardSkillIdentity(card) {
    if (!card) {
      return {
        name: '',
        sub: '',
        linesText: '',
        fullText: '',
        isColdClone: false,
        originalSkill: '',
        isTalent: false
      };
    }

    const nameEl = card.querySelector('.pk-name');
    const subEl = card.querySelector('.pk-sub');
    const linesEl = card.querySelector('.pk-lines');
    const talentEl = card.querySelector('.pk-talent');
    const badgeEl = card.querySelector('.pk-badge');

    const name = (nameEl?.textContent || '').trim();
    const sub = (subEl?.textContent || '').trim();
    const linesText = (linesEl?.textContent || '').trim();
    const fullText = (card.textContent || '').trim();
    const badgeText = (badgeEl?.textContent || '').trim().toLowerCase();

    const lowerName = name.toLowerCase();
    const lowerSub = sub.toLowerCase();
    const lowerLines = linesText.toLowerCase();
    const lowerFull = fullText.toLowerCase();

    // 檢查是否為法師特性「永恆之霜 / 冰霜持續 (Escarcha persistente / allColdBolt)」之克隆卡片：
    // 在遊戲中，此特性會將 firebolt (火箭術) 與 lightning (雷擊術) 的外觀名改為「冰箭術」
    // 但其副標題 sub 或說明 lines 會保留原始技能名稱 (例如「火箭術 · Nv 2」或「❄ 這是你的 火箭術」)
    let isColdClone = false;
    let originalSkill = name;

    const hasColdCloneIndicator = lowerFull.includes('escarcha persistente') ||
                                 lowerFull.includes('es tu') ||
                                 lowerFull.includes('這是你的') ||
                                 lowerLines.includes('❄') ||
                                 (talentEl && talentEl.textContent.includes('❄'));

    const isShowingColdBolt = lowerName.includes('冰箭') || lowerName.includes('cold bolt') || lowerName.includes('coldbolt') || lowerName.includes('hielo');

    // 檢查副標題或說明中是否包含原始箭術
    const containsFireBolt = lowerSub.includes('火箭') || lowerSub.includes('fire bolt') || lowerSub.includes('firebolt') || lowerSub.includes('fuego') ||
                             lowerLines.includes('火箭') || lowerLines.includes('fire bolt') || lowerLines.includes('firebolt') || lowerLines.includes('fuego');
    const containsLightning = lowerSub.includes('雷擊') || lowerSub.includes('lightning') || lowerSub.includes('relámpago') || lowerSub.includes('relampago') ||
                              lowerLines.includes('雷擊') || lowerLines.includes('lightning') || lowerLines.includes('relámpago') || lowerLines.includes('relampago');

    if (isShowingColdBolt && (hasColdCloneIndicator || containsFireBolt || containsLightning)) {
      if (containsFireBolt) {
        isColdClone = true;
        originalSkill = '火箭術';
      } else if (containsLightning) {
        isColdClone = true;
        originalSkill = '雷擊術';
      }
    }

    const isTalent = lowerFull.includes('escarcha persistente') || lowerFull.includes('永恆之霜') ||
                    lowerFull.includes('冰霜持續') || badgeText.includes('talento') ||
                    badgeText.includes('天賦') || badgeText.includes('特性');

    return {
      name,
      sub,
      linesText,
      fullText,
      isColdClone,
      originalSkill,
      isTalent
    };
  }

  // 技能名稱比對函式 (支援中英西雙語、普攻多別名、術字容錯比對、冰箭克隆精密防禦)
  function isSkillMatched(skillList, cardText, cardName, cardEl = null) {
    if (!skillList || skillList.length === 0) return false;
    const lowerText = (cardText || '').toLowerCase();
    const lowerName = (cardName || '').toLowerCase();

    // 若傳入了 cardEl 則解析精準身分
    const idInfo = cardEl ? getCardSkillIdentity(cardEl) : null;

    for (const rawSkill of skillList) {
      const s = (rawSkill || '').toLowerCase().trim();
      if (!s) continue;

      // 特殊處理：普通攻擊 / 普攻別名比對 (精準識別「攻擊：雙手長矛」、「攻擊：屬性附加」等武器/普攻升級)
      if (s === '普通攻擊' || s === '普攻' || s === '普攻流' || s === '基本攻擊' ||
          s === 'basic attack' || s === 'normal attack' || s === '攻擊' || s === 'attack' || s === 'ataque') {
        if (isBasicAttackCard(cardText, cardName, cardEl)) {
          return true;
        }
        continue;
      }

      // 關鍵防呆：若此張卡片已被判定為「普通攻擊衍生卡」(例如「攻擊：雙手長矛」、「攻擊：屬性附加」)，
      // 則它絕不是常規獨立技能 (如火箭術、冰箭術、雷擊術等)！
      // 嚴禁因為其說明文字中包含「火箭術」、「冰箭」等字眼而誤判為該技能！
      if (isBasicAttackCard(cardText, cardName, cardEl)) {
        continue;
      }

      // 常見技能別名對照表 (中/英/西)
      const aliasMap = {
        // 官方圖書館最新命名與舊稱雙向別名相容
        '箭矢暴雨': ['箭矢暴雨', '連環箭雨', 'arrow rain', 'tormenta de flechas'],
        '連環箭雨': ['箭矢暴雨', '連環箭雨', 'arrow rain', 'tormenta de flechas'],
        '撤退': ['撤退', '後退迴避', 'attention retrait', 'retreat', 'retirada'],
        '後退迴避': ['撤退', '後退迴避', 'attention retrait', 'retreat', 'retirada'],
        '奧術射擊': ['奧術射擊', '秘法射擊', 'arcane shot', 'disparo arcano'],
        '秘法射擊': ['奧術射擊', '秘法射擊', 'arcane shot', 'disparo arcano'],
        '火焰箭': ['火焰箭', '火箭', 'fire arrow', 'flecha de fuego'],
        '天使之光': ['天使之光', '十字架神罰', '驅魔', 'signum crucis', 'signum', 'crucis'],
        '十字架神罰': ['天使之光', '十字架神罰', '驅魔', 'signum crucis', 'signum', 'crucis'],
        '神聖重擊': ['神聖重擊', '聖光重擊', 'holy smite', 'holy strike', 'golpe sagrado', 'macemastery'],
        '聖光重擊': ['神聖重擊', '聖光重擊', 'holy smite', 'holy strike', 'golpe sagrado', 'macemastery'],
        '噴砂': ['噴砂', '噴沙', 'sand attack', 'ataque de arena'],
        '噴沙': ['噴砂', '噴沙', 'sand attack', 'ataque de arena'],
        '毒藥瓶': ['毒藥瓶', '毒霧爆彈', 'poison bomb', 'bomba de veneno'],
        '毒霧爆彈': ['毒藥瓶', '毒霧爆彈', 'poison bomb', 'bomba de veneno'],
        '飛刀扇': ['飛刀扇', '飛刀陣', 'fan of knives', 'abanico de cuchillos'],
        '飛刀陣': ['飛刀扇', '飛刀陣', 'fan of knives', 'abanico de cuchillos'],
        '露天商店': ['露天商店', '手推車折價', 'vending', 'tienda ambulante'],
        '手推車折價': ['露天商店', '手推車折價', 'vending', 'tienda ambulante'],
        '負重量上升': ['負重量上升', '增加重量限制', 'enlarge weight', 'aumento de peso'],
        '增加重量限制': ['負重量上升', '增加重量限制', 'enlarge weight', 'aumento de peso'],
        '聖錘 十字星': ['聖錘 十字星', '聖錘十字星', '聖十字審判', 'grand cross', 'grande cruz'],
        '聖錘十字星': ['聖錘 十字星', '聖錘十字星', '聖十字審判', 'grand cross', 'grande cruz'],
        '聖十字審判': ['聖錘 十字星', '聖錘十字星', '聖十字審判', 'grand cross', 'grande cruz'],
        '聖母之祈福': ['聖母之祈福', '聖之祈福', 'benedictio', 'bendición sagrada'],
        '聖之祈福': ['聖母之祈福', '聖之祈福', 'benedictio', 'bendición sagrada'],
        '脅持': ['脅持', '恐嚇', 'intimidate', 'intimidación'],
        '恐嚇': ['脅持', '恐嚇', 'intimidate', 'intimidación'],
        '旋風斧': ['旋風斧', '戰斧颶風', 'axe tornado', 'tornado de hacha'],
        '戰斧颶風': ['旋風斧', '戰斧颶風', 'axe tornado', 'tornado de hacha'],
        '回力斧': ['回力斧', '迴旋斧', 'axe boomerang', 'hacha bumerán'],
        '迴旋斧': ['回力斧', '迴旋斧', 'axe boomerang', 'hacha bumerán'],
        '衝擊震地': ['衝擊震地', '衝擊撼動', 'rush quake', 'impacto telúrico'],
        '衝擊撼動': ['衝擊震地', '衝擊撼動', 'rush quake', 'impacto telúrico'],
        '火箭': ['火箭', '火箭術', 'fire bolt', 'firebolt', 'lanza de fuego'],
        '火箭術': ['火箭', '火箭術', 'fire bolt', 'firebolt', 'lanza de fuego'],
        '冰箭': ['冰箭', '冰箭術', 'cold bolt', 'coldbolt', 'lanza de hielo', '水箭', '水箭術'],
        '冰箭術': ['冰箭', '冰箭術', 'cold bolt', 'coldbolt', 'lanza de hielo', '水箭', '水箭術'],
        '水箭': ['冰箭', '冰箭術', 'cold bolt', 'coldbolt', 'lanza de hielo', '水箭', '水箭術'],
        '水箭術': ['冰箭', '冰箭術', 'cold bolt', 'coldbolt', 'lanza de hielo', '水箭', '水箭術'],
        '雷擊': ['雷擊', '雷擊術', 'lightning bolt', 'lightning', 'relámpago', 'relampago'],
        '雷擊術': ['雷擊', '雷擊術', 'lightning bolt', 'lightning', 'relámpago', 'relampago'],
        '雷爆': ['雷爆', '雷爆術', 'thunderstorm', 'tormenta'],
        '雷爆術': ['雷爆', '雷爆術', 'thunderstorm', 'tormenta'],
        '火牆': ['火牆', '火焰之壁', 'fire wall', 'firewall', 'muro de fuego'],
        '火焰之壁': ['火牆', '火焰之壁', 'fire wall', 'firewall', 'muro de fuego'],
        '火球': ['火球', '火球術', 'fire ball', 'fireball', 'bola de fuego'],
        '火球術': ['火球', '火球術', 'fire ball', 'fireball', 'bola de fuego'],
        '狂擊': ['狂擊', 'bash', 'golpe fulminante'],
        '怒爆': ['怒爆', 'magnum break', 'magnum'],
        '治癒': ['治癒', '治癒術', 'heal', 'curación', 'curacion'],
        '治癒術': ['治癒', '治癒術', 'heal', 'curación', 'curacion'],
        '天使之淚': ['天使之淚', '製造聖水', '聖水', 'aqua benedicta', 'agua bendita', 'aqua'],
        '製造聖水': ['天使之淚', '製造聖水', '聖水', 'aqua benedicta', 'agua bendita', 'aqua'],
        '聖水': ['天使之淚', '製造聖水', '聖水', 'aqua benedicta', 'agua bendita', 'aqua'],
        // 二轉技能別名對照 (台版 HANS / 國際版 / 原文)
        '光耀之堂': ['光耀之堂', 'sanctuary', 'santuario'],
        '暗之障壁': ['暗之障壁', 'safety wall', 'muro de seguridad', '暗壁'],
        '聖之祈福': ['聖之祈福', 'benedictio', 'bendición sagrada'],
        '十字驅魔攻擊': ['十字驅魔攻擊', '十字驅魔', 'magnus exorcismus', 'magnus'],
        '神威祈福': ['神威祈福', 'impositio manus', 'impositio'],
        '聖母之頌歌': ['聖母之頌歌', '聖母之歌', 'magnificat'],
        '阿修羅霸凰拳': ['阿修羅霸凰拳', '阿修羅', 'asura strike', 'golpe asura'],
        '連環全身掌': ['連環全身掌', 'chain combo', 'combo en cadena'],
        '猛龍誇強': ['猛龍誇強', 'combo finish', 'remate'],
        '音速投擲': ['音速投擲', 'sonic blow', 'golpe sonico'],
        '無影之牙': ['無影之牙', 'grimtooth'],
        '暴風雪': ['暴風雪', 'storm gust', 'ráfaga de tormenta'],
        '隕石術': ['隕石術', 'meteor storm', 'tormenta de meteoros'],
        '怒雷強擊': ['怒雷強擊', 'lord of vermilion', 'señor del bermellón'],
        '雷鳴術': ['雷鳴術', 'jupitel thunder', 'trueno de júpiter'],
        '霜凍之術': ['霜凍之術', 'frost nova', 'nova de escarcha'],
        '火柱攻擊': ['火柱攻擊', 'fire pillar', 'pilar de fuego'],
        '地震術': ['地震術', 'earth spike', 'pico de tierra'],
        '崩裂術': ['崩裂術', 'heavens drive', "heaven's drive", 'heavens drive'],
        '自動念咒': ['自動念咒', 'hindsight', 'autospell'],
        '隨機技能': ['隨機技能', 'abracadabra'],
        '騎乘攻擊': ['騎乘攻擊', 'brandish spear', 'barrido de lanza'],
        '衝鋒攻擊': ['衝鋒攻擊', 'charge attack', 'ataque a la carga'],
        '連刺攻擊': ['連刺攻擊', 'pierce'],
        '投擲長矛攻擊': ['投擲長矛攻擊', 'spear boomerang', 'lanza bumerán'],
        '怪物互擊': ['怪物互擊', 'bowling bash', 'derribo en cadena'],
        '聖十字攻擊': ['聖十字攻擊', 'holy cross', 'cruz sagrada'],
        '聖十字審判': ['聖十字審判', 'grand cross', 'grande cruz'],
        '戰斧颶風': ['戰斧颶風', 'axe tornado', 'tornado de hacha'],
        '無視體型攻擊': ['無視體型攻擊', 'weapon perfection', 'arma perfecta'],
        '奧義箭亂舞': ['奧義箭亂舞', 'arrow vulcan', 'vulcano de flechas'],
        '戰鼓震天': ['戰鼓震天', 'a drum on the battlefield', 'tambor en el campo de batalla'],
        '霸體': ['霸體', 'endure'],
        '心靈爆破': ['心靈爆破', 'napalm beat', 'napalm'],
        '聖靈召喚': ['聖靈召喚', 'soul strike', 'soulstrike'],
        '冰凍術': ['冰凍術', 'frost diver', 'frost'],
        '火狩': ['火狩', 'sight'],
        // 盜賊技能相容支援
        '影步': ['影步', '暗影步', '影子步', 'shadowstep', 'shadow step', 'paso sombrío', 'paso sombrio'],
        '暗影步': ['影步', '暗影步', '影子步', 'shadowstep', 'shadow step', 'paso sombrío', 'paso sombrio'],
        'shadowstep': ['影步', '暗影步', '影子步', 'shadowstep', 'shadow step', 'paso sombrío', 'paso sombrio'],
        // 特性 / 狀態技能擴充支援
        '永恆之霜': ['永恆之霜', '冰霜持續', '永續冰霜', 'escarcha persistente', 'escarcha', 'persistent frost'],
        '冰霜持續': ['永恆之霜', '冰霜持續', '永續冰霜', 'escarcha persistente', 'escarcha', 'persistent frost'],
        '雙重施法': ['雙重施法', 'doble casteo', 'double cast']
      };

      const aliases = aliasMap[s] || [s];

      // 若這是一張克隆卡，比對其原生技能
      if (idInfo && idInfo.isColdClone) {
        const orig = idInfo.originalSkill.toLowerCase();
        if (aliases.some(a => orig.includes(a) || a.includes(orig))) {
          return true;
        }
      }

      if (aliases.some(alias => lowerText.includes(alias) || lowerName.includes(alias))) {
        return true;
      }

      // 標準包含檢查
      if (lowerText.includes(s) || lowerName.includes(s)) {
        return true;
      }

      // 若技能結尾為「術」，去掉「術」再比對（例如：火箭術 -> 火箭）
      if (s.endsWith('術') && s.length > 1) {
        const base = s.slice(0, -1);
        if (lowerText.includes(base) || lowerName.includes(base)) {
          return true;
        }
      }

      // 若技能沒有「術」，加上「術」比對（例如：火箭 -> 火箭術）
      if (!s.endsWith('術')) {
        const withShu = s + '術';
        if (lowerText.includes(withShu) || lowerName.includes(withShu)) {
          return true;
        }
      }
    }
    return false;
  }

  /**
   * 檢測當前角色技能槽位是否已滿 (如三導管法師已選滿 4/4 個技能)
   * 當滿槽時，遊戲內部 freshChoices 關閉，不再產生新技能，只出已學技能的升級！
   */
  function areSkillSlotsFull() {
    try {
      // 0. 最強直接證據：若畫面上出現任何帶有 .pk-ribbon (Nuevo / 新技能) 的技能卡，槽位絕對未滿！
      const hasRibbonCard = document.querySelector('#pk-cards .pk-card .pk-ribbon, #picker .pk-ribbon');
      if (hasRibbonCard) {
        return false;
      }

      // 1. 若畫面上發現任何空技能槽 (+ 號格)，絕對代表槽位未滿
      const emptySlot = document.querySelector('#lu-sockets .skill-slot.empty, #skillbar .skill-slot.empty, #lu-sockets .empty, #skillbar .empty, #lu-sockets [data-empty="true"], #skillbar [data-empty="true"]');
      if (emptySlot) {
        return false;
      }

      // 2. 檢測 #lu-sockets 升級彈窗中的滿槽文字與槽位比例
      const luSockets = document.getElementById('lu-sockets');
      if (luSockets && !luSockets.classList.contains('hidden') && luSockets.style.display !== 'none') {
        const text = luSockets.textContent || '';
        // 優先精確解析比例：例如 "技能 3/4" 或 "Habilidades 4/4"
        const match = text.match(/(?:Habilidades|Skills|技能)?\s*(\d+)\s*\/\s*(\d+)/i);
        if (match) {
          const cur = parseInt(match[1], 10);
          const max = parseInt(match[2], 10);
          if (!isNaN(cur) && !isNaN(max) && max > 0) {
            return cur >= max;
          }
        }

        // 明確出現全滿提示語
        if (/Huecos llenos|ya solo puedes mejorar|技能欄已滿|技能槽位已滿/i.test(text)) {
          return true;
        }

        // 統計 #lu-sockets 內實際非空的技能槽位數 (排除 basic 普通攻擊槽與 empty 槽)
        const filledSlots = luSockets.querySelectorAll('.skill-slot:not(.empty):not(.basic)');
        if (filledSlots.length > 0) {
          return filledSlots.length >= 4;
        }
      }

      // 3. 備援檢測：主畫面底部 HUD #skillbar 中已擁有的主動技能數 (排除普攻 basic 與空格)
      const skillbar = document.getElementById('skillbar');
      if (skillbar) {
        const skills = skillbar.querySelectorAll('.skill-slot:not(.empty):not(.basic)');
        if (skills.length > 0) {
          return skills.length >= 4;
        }
      }
    } catch (e) {
      console.warn('[RO Controller] areSkillSlotsFull 檢測異常:', e);
    }
    return false;
  }

  /**
   * 檢測玩家設定的專注技能是否已全數學習就緒 (例如法師「三導管成形」)
   * 只要專注技能全員在身，即視為流派大成 (Build Formed)，立即解鎖放逐功能！
   */
  function isFocusBuildFormed(focusList) {
    if (!focusList || focusList.length === 0) return false;
    try {
      // 技能槽位若還有空位，絕不視為已滿槽，必須優先填滿技能格！
      if (!areSkillSlotsFull()) {
        return false;
      }
      return true;
    } catch (e) {
      console.warn('[RO Controller] isFocusBuildFormed 檢測異常:', e);
    }
    return false;
  }

  /**
   * 判定一張卡片是否為專注目標 (Focus Target)
   * 具備克隆身分防護：克隆自雷擊術/火箭術的冰箭卡，若原始技能命中專注，100% 視為專注目標！
   */
  /**
   * 判定技能卡片類型歸類 (根據 7 大核心情境)：
   * - 'preferred' (優先): 位於玩家勾選的優先名單中 (含克隆/普攻命中)
   * - 'excluded' (不選): 位於不選名單中、未優先的普攻、或滿槽時的新技能
   * - 'normal' (正常): 既不是優先也不是不選的一般技能 (未滿槽時的新技能亦屬正常)
   */
  function getSkillCardCategory(card, focusList, banishList, slotsFull = true) {
    if (!card) return 'normal';
    const cardText = (card.textContent || '').toLowerCase();
    const cardName = card.querySelector('.pk-name')?.textContent?.trim() || '';

    // 1. 優先 (Preferred)
    if (isCardFocusTarget(card, focusList, banishList)) {
      return 'preferred';
    }

    // 神祇絕對不歸類為不選
    if (cardText.includes('deity') || cardText.includes('神祇')) {
      return 'normal';
    }

    // 2. 不選 (Excluded)
    // A. 未勾選為優先的普通攻擊卡
    if (isBasicAttackCard(cardText, cardName, card)) {
      return 'excluded';
    }

    // B. 明確在不選名單 (banishList) 中的技能 (包含克隆的原生技能)
    const idInfo = getCardSkillIdentity(card);
    const inBanishList = idInfo.isColdClone
      ? isSkillMatched(banishList, '', idInfo.originalSkill, null)
      : isSkillMatched(banishList, cardText, cardName, card);
    if (inBanishList) {
      return 'excluded';
    }

    // C. 滿槽時出現的新技能 (已有 4 槽，無法再選新技能) 視為不選
    const hasRibbon = !!card.querySelector('.pk-ribbon');
    if (hasRibbon && slotsFull) {
      return 'excluded';
    }

    // 3. 正常 (Normal)
    return 'normal';
  }

  function isCardFocusTarget(card, focusList, banishList) {
    if (!focusList || focusList.length === 0) return false;
    const cardText = (card.textContent || '').toLowerCase();
    const cardName = card.querySelector('.pk-name')?.textContent?.trim() || '';

    // 若為普通攻擊衍生卡 (如「攻擊：雙手長矛」、「攻擊：屬性附加」等各類武器普攻卡)
    if (isBasicAttackCard(cardText, cardName, card)) {
      return focusList.some(f => {
        const lf = (f || '').toLowerCase().trim();
        if (!lf) return false;
        // 1. 廣義普攻/攻擊關鍵字命中
        if (lf === '普通攻擊' || lf === '普攻' || lf === '普攻流' || lf === '基本攻擊' ||
            lf === '攻擊' || lf === 'attack' || lf === 'basic attack' || lf === 'normal attack' ||
            lf === 'ataque' || lf === 'ataque básico' || lf === 'ataque basico') {
          return true;
        }
        // 2. 玩家在焦點清單中指定了特定武器名稱 (例如「雙手長矛」、「長矛」、「攻擊：雙手長矛」)
        if (cardText.includes(lf) || cardName.toLowerCase().includes(lf)) {
          return true;
        }
        // 3. 玩家輸入的關鍵詞本身符合普攻特徵
        if (isBasicAttackCard(lf, lf)) {
          return true;
        }
        return false;
      });
    }

    const idInfo = getCardSkillIdentity(card);

    if (idInfo.isColdClone) {
      // 1. 克隆卡原生技能命中專注 (例如原生為雷擊術，且玩家專注了雷擊術) -> 命中專注！
      if (isSkillMatched(focusList, '', idInfo.originalSkill, null)) {
        return true;
      }
      // 2. 原生技能未專注，但玩家專注了「冰箭術/水箭術」，且原生技能未被放逐 -> 亦視為專注
      const isTargetingCold = focusList.some(f => {
        const lf = f.toLowerCase();
        return lf.includes('冰箭') || lf.includes('水箭') || lf.includes('cold') || lf.includes('hielo');
      });
      if (isTargetingCold) {
        const isOrigBanished = banishList && banishList.length > 0 && isSkillMatched(banishList, '', idInfo.originalSkill, null);
        if (!isOrigBanished) return true;
      }
      return false;
    }

    return isSkillMatched(focusList, cardText, cardName, card);
  }

  /**
   * 判定一張卡片是否為放逐目標 (Banish Target)
   * 具備絕對防護：
   * 1. 神祇 (Deity) 絕對不放逐
   * 2. 任何命中專注名單的卡片 (包含其克隆身分) 絕對不放逐！(Focus 永遠優先保護)
   * 3. 克隆卡片僅比對其「原生技能」(例如原生為雷爆術)，絕不可因其借用了「冰箭術」外觀而誤放逐！
   * 4. 未專注的普通攻擊升級卡視為放逐對象
   * 5. 若專注流派已成形 (三導管在身)，非專注的新技能 (第四招搶槽技能) 均列為放逐對象！
   */
  function isCardBanishTarget(card, focusList, banishList) {
    const cardText = (card.textContent || '').toLowerCase();
    const cardName = card.querySelector('.pk-name')?.textContent?.trim() || '';

    // 神祇絕對不放逐
    if (cardText.includes('deity') || cardText.includes('神祇')) return false;

    // 專注目標絕對不放逐！(徹底杜絕「我明明專注雷擊卻放逐雷擊克隆」的判定衝突)
    if (isCardFocusTarget(card, focusList, banishList)) {
      return false;
    }

    const idInfo = getCardSkillIdentity(card);
    let isBanish = false;
    if (idInfo.isColdClone) {
      // 克隆卡：僅比對其原生技能是否在放逐清單中，絕不依據外觀卡名比對！
      isBanish = isSkillMatched(banishList, '', idInfo.originalSkill, null);
    } else {
      isBanish = isSkillMatched(banishList, cardText, cardName, card);
    }

    // 未專注的普通攻擊升級卡視為放逐對象
    const isBasicAttack = isBasicAttackCard(cardText, cardName, card);
    if (isBasicAttack) {
      return true;
    }

    if (isBanish) return true;

    // 4. 新技能 (.pk-ribbon) 放逐判定：
    const fillSlotsFirst = !!config.banishOnlyWhenSlotsFull;
    const hasFocus = focusList && focusList.length > 0;
    const hasRibbon = !!card.querySelector('.pk-ribbon');

    if (hasRibbon) {
      // 若 4 格槽位已全滿，新技能不應該再出現，若出現必為放逐對象
      if (areSkillSlotsFull()) {
        return true;
      }
      // 若玩家開啟「優先填滿技能」(fillSlotsFirst)：
      // 只要 4 格技能槽尚未填滿，且此新技能不在放逐清單中，它就是用來填滿槽位的技能，絕對不能視為放逐對象！
      if (fillSlotsFirst) {
        return false;
      }
      // 若玩家未開啟「優先填滿技能」(例如三導管純粹流派，不想選第 4 招)：
      // 當專注技能已設定時，任何非專注新技能都視為意圖佔位的非目標技能，一律放逐！
      if (hasFocus) {
        return true;
      }
    }

    return false;
  }

  // ==========================================
  // 5.1 關卡道具與神祇卡專用識別與目標判定
  // ==========================================

  /**
   * 文字正規化工具 (去除西語重音符號、轉換小寫、統一空白)
   * 確保西班牙語 (ó/o, í/i, é/e, á/a)、英語與中文比對完全精準
   */
  function normalizeTextForMatch(str) {
    if (!str) return '';
    return String(str)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\u4e00-\u9fa5]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * 判定當前選卡視窗是否為關卡道具/寶箱獎勵面板 (In-Run Item / Chest Picker Modal)
   */
  function isItemPickerModal(cards) {
    const pickerTitle = (document.getElementById('pk-title')?.textContent || '').toLowerCase();
    const itemTitles = [
      'cofre', 'chest', '寶箱', 'recompensa', 'reward', '獎勵',
      'tesoro', 'treasure', 'botin', 'botín', 'loot', 'objeto',
      'item', 'artículo', 'articulo', 'premio'
    ];
    if (itemTitles.some(t => pickerTitle.includes(t))) return true;

    const luSockets = (document.getElementById('lu-sockets')?.textContent || '').toLowerCase();
    if (luSockets.includes('objetos') || luSockets.includes('runitems') || (luSockets.includes('items') && !luSockets.includes('skills') && !luSockets.includes('habilidades'))) {
      return true;
    }

    if (Array.isArray(cards) && cards.length > 0) {
      if (cards.some(c => isItemCard(c))) return true;
    }
    return false;
  }

  /**
   * 判定一張卡片是否為關卡內道具/神祇卡 (In-Run Item Card)
   * 採用多重防偽判定，精確區隔技能卡與寶箱道具卡：
   * 1. 卡片徽章含有 Habilidad / 技能 或子標題含 Nv / Lv / Pasiva / Activa 則必為技能
   * 2. 卡片名稱、子標題或全文含有藥水/秘藥/祝福/料理/神祇等關鍵字必為道具
   * 3. 圖示路徑含有 runitems/、items/ 或符合 RUN_ITEMS_DATABASE 圖示編號必為道具
   * 4. 視窗標題含有寶箱/獎勵 (Cofre / Chest / Recompensa) 必為道具
   */
  function isItemCard(card) {
    if (!card) return false;

    // 先檢查明確的技能特徵 (若有則非道具)
    const badge = (card.querySelector('.pk-badge')?.textContent || '').toLowerCase();
    if (badge.includes('habilidad') || badge.includes('技能')) {
      return false;
    }
    const sub = (card.querySelector('.pk-sub')?.textContent || '').toLowerCase();
    if (sub.includes('pasiva') || sub.includes('activa') || sub.includes('passive') || sub.includes('active') || /nv\s*\d+|lv\s*\d+/i.test(sub)) {
      return false;
    }
    const ribbon = card.querySelector('.pk-ribbon');
    if (ribbon && /nueva|new|新/i.test(ribbon.textContent || '')) {
      return false;
    }

    // 檢查卡片文字是否包含道具關鍵字 (支援西語無重音、英語、中文)
    const normName = normalizeTextForMatch(card.querySelector('.pk-name')?.textContent || '');
    const normSub = normalizeTextForMatch(sub);
    const normFull = normalizeTextForMatch(card.textContent || '');

    const itemKeywords = [
      'pocion', 'potion', '藥水',
      'elixir', '秘藥',
      'bendicion', 'blessing', '祝福',
      'plato', 'dish', '料理',
      'deity', 'deidad', 'dios', '神祇',
      'avaricia', 'greed', '貪婪',
      'descubrimiento', 'discovery', '尋寶',
      'sorpresa', 'surprise', '驚奇',
      'abundancia', 'plenty', '豐饒',
      'baluarte', 'bulwark', '堡壘'
    ];
    if (itemKeywords.some(kw => normName.includes(kw) || normSub.includes(kw))) {
      return true;
    }

    // 檢查圖示路徑
    const imgSrc = (card.querySelector('.pk-art img')?.src || '').toLowerCase();
    if (imgSrc.includes('runitems/') || imgSrc.includes('assets/items/') || imgSrc.includes('/items/')) {
      return true;
    }

    // 比對 RUN_ITEMS_DATABASE 圖示與 ID
    if (Array.isArray(RUN_ITEMS_DATABASE)) {
      for (const it of RUN_ITEMS_DATABASE) {
        if (it.icon && (imgSrc.includes('/' + it.icon + '.') || imgSrc.includes('_' + it.icon + '.') || imgSrc.endsWith(it.icon + '.png'))) {
          return true;
        }
        if (it.id && (imgSrc.includes(it.id.toLowerCase()) || normFull.includes(it.id.toLowerCase()))) {
          return true;
        }
      }
    }

    // 檢查彈出視窗標題
    const pickerTitle = (document.getElementById('pk-title')?.textContent || '').toLowerCase();
    const itemTitles = [
      'cofre', 'chest', '寶箱', 'recompensa', 'reward', '獎勵',
      'tesoro', 'treasure', 'botin', 'botín', 'loot', 'objeto', 'item'
    ];
    if (itemTitles.some(t => pickerTitle.includes(t))) {
      return true;
    }

    return false;
  }

  /**
   * 精準提取關卡道具身分 (ID, Slot, 名稱)
   * 支援西語 (Spanish)、英語 (English)、繁體中文 (Traditional Chinese)
   * 及圖示檔案編號 (Icon Number) 的全方位雙重比對
   */
  function getItemIdentity(card) {
    if (!card) return { id: '', slot: 'item', name_zh: '', name_en: '', name_es: '', desc: '' };
    const rawName = card.querySelector('.pk-name')?.textContent?.trim() || '';
    const rawSub = card.querySelector('.pk-sub')?.textContent?.trim() || '';
    const rawFull = card.textContent || '';
    const normName = normalizeTextForMatch(rawName);
    const normSub = normalizeTextForMatch(rawSub);
    const normFull = normalizeTextForMatch(rawFull);
    const imgSrc = (card.querySelector('.pk-art img')?.src || '').toLowerCase();

    if (Array.isArray(RUN_ITEMS_DATABASE)) {
      // 1. 第一順位：精準名稱比對 (Normalized Name Match)
      for (const it of RUN_ITEMS_DATABASE) {
        const itZh = normalizeTextForMatch(it.name_zh);
        const itEn = normalizeTextForMatch(it.name_en);
        const itEs = normalizeTextForMatch(it.name_es);

        if (normName && ((itZh && normName.includes(itZh)) || (itEn && normName.includes(itEn)) || (itEs && normName.includes(itEs)))) {
          return it;
        }
      }

      // 2. 第二順位：卡片全文比對 (Full Card Text Match)
      for (const it of RUN_ITEMS_DATABASE) {
        const itZh = normalizeTextForMatch(it.name_zh);
        const itEn = normalizeTextForMatch(it.name_en);
        const itEs = normalizeTextForMatch(it.name_es);

        if (normFull && ((itZh && normFull.includes(itZh)) || (itEn && normFull.includes(itEn)) || (itEs && normFull.includes(itEs)))) {
          return it;
        }
      }

      // 3. 第三順位：圖示檔名編號比對 (Icon Number Match, 如 546.png, 12315.png, 2357.png)
      for (const it of RUN_ITEMS_DATABASE) {
        if (it.icon && (imgSrc.includes('/' + it.icon + '.') || imgSrc.includes('_' + it.icon + '.') || imgSrc.endsWith(it.icon + '.png') || imgSrc === it.icon + '.png')) {
          // 針對 501 圖示防呆 (回復藥水與尋寶藥水)
          if (it.icon === '501') {
            if (normFull.includes('descubrimiento') || normFull.includes('discovery') || normFull.includes('尋寶')) {
              const discItem = RUN_ITEMS_DATABASE.find(x => x.id === 'p_discovery');
              if (discItem) return discItem;
            } else if (normFull.includes('regeneracion') || normFull.includes('regen') || normFull.includes('回復')) {
              const regenItem = RUN_ITEMS_DATABASE.find(x => x.id === 'p_regen');
              if (regenItem) return regenItem;
            }
          }
          return it;
        }
        if (it.id && (imgSrc.includes(it.id.toLowerCase()) || normFull.includes(it.id.toLowerCase()))) {
          return it;
        }
      }

      // 4. 第四順位：核心關鍵字防呆比對 (Fallback Keywords)
      const keywordMap = [
        { kw: 'avaricia', id: 'p_greed' },
        { kw: 'avarice', id: 'p_greed' },
        { kw: 'descubrimiento', id: 'p_discovery' },
        { kw: 'discovery', id: 'p_discovery' },
        { kw: 'sorpresa', id: 'e_surprise' },
        { kw: 'surprise', id: 'e_surprise' },
        { kw: 'abundancia', id: 'b_plenty' },
        { kw: 'plenty', id: 'b_plenty' },
        { kw: 'baluarte', id: 'g_bulwark' },
        { kw: 'bulwark', id: 'g_bulwark' },
      ];
      for (const km of keywordMap) {
        if (normFull.includes(km.kw)) {
          if (km.id === 'p_greed' && (normFull.includes('deity') || normFull.includes('deidad') || normFull.includes('神祇'))) {
            const gAvarice = RUN_ITEMS_DATABASE.find(x => x.id === 'g_avarice');
            if (gAvarice) return gAvarice;
          }
          const matched = RUN_ITEMS_DATABASE.find(x => x.id === km.id);
          if (matched) return matched;
        }
      }
    }

    let derivedSlot = 'item';
    if (normFull.includes('plato') || normFull.includes('料理') || normFull.includes('dish')) {
      derivedSlot = 'dish';
    } else if (normFull.includes('deity') || normFull.includes('神祇') || normFull.includes('deidad')) {
      derivedSlot = 'deity';
    } else if (normFull.includes('poc') || normFull.includes('藥水') || normFull.includes('potion')) {
      derivedSlot = 'potion';
    } else if (normFull.includes('elixir') || normFull.includes('秘藥')) {
      derivedSlot = 'elixir';
    } else if (normFull.includes('bendic') || normFull.includes('祝福') || normFull.includes('blessing')) {
      derivedSlot = 'blessing';
    }
    return { id: '', slot: derivedSlot, name_zh: rawName, name_en: rawName, name_es: rawName, desc: rawSub };
  }

  /**
   * 判定一張卡片是否命中道具專注名單 (支援 ID、多語言名稱與圖示雙層檢測)
   */
  function isItemFocusTarget(card, focusList) {
    if (!focusList || focusList.length === 0 || !card) return false;
    const item = getItemIdentity(card);
    const rawName = card.querySelector('.pk-name')?.textContent || '';
    const normName = normalizeTextForMatch(rawName);
    const normFull = normalizeTextForMatch(card.textContent || '');
    const imgSrc = (card.querySelector('.pk-art img')?.src || '').toLowerCase();

    return focusList.some(f => {
      const targetId = String(f).trim();
      if (!targetId) return false;
      const targetLower = targetId.toLowerCase();

      // 1. 若辨識出的 item.id 與目標 focus ID 相符，直接判定成功！
      if (item.id && item.id.toLowerCase() === targetLower) {
        return true;
      }

      // 2. 從資料庫查詢該 focus ID 的完整資訊，進行多語言與圖示雙重比對
      const dbItem = Array.isArray(RUN_ITEMS_DATABASE) ? RUN_ITEMS_DATABASE.find(x => x.id.toLowerCase() === targetLower) : null;
      if (dbItem) {
        const itZh = normalizeTextForMatch(dbItem.name_zh);
        const itEn = normalizeTextForMatch(dbItem.name_en);
        const itEs = normalizeTextForMatch(dbItem.name_es);

        if (itZh && (normName.includes(itZh) || normFull.includes(itZh))) return true;
        if (itEn && (normName.includes(itEn) || normFull.includes(itEn))) return true;
        if (itEs && (normName.includes(itEs) || normFull.includes(itEs))) return true;

        if (dbItem.icon && (imgSrc.includes('/' + dbItem.icon + '.') || imgSrc.includes('_' + dbItem.icon + '.') || imgSrc.endsWith(dbItem.icon + '.png'))) {
          if (dbItem.icon === '501') {
            if (targetLower === 'p_discovery' && (normFull.includes('descubrimiento') || normFull.includes('discovery') || normFull.includes('尋寶'))) return true;
            if (targetLower === 'p_regen' && (normFull.includes('regeneracion') || normFull.includes('regen') || normFull.includes('回復'))) return true;
          } else {
            return true;
          }
        }
      }

      // 3. 通用字串比對備援
      return (item.name_zh && normalizeTextForMatch(item.name_zh).includes(targetLower)) ||
             (item.name_en && normalizeTextForMatch(item.name_en).includes(targetLower)) ||
             (item.name_es && normalizeTextForMatch(item.name_es).includes(targetLower)) ||
             normName.includes(targetLower) ||
             normFull.includes(targetLower);
    });
  }

  /**
   * 判定一張卡片是否命中道具放逐名單 (支援 ID、多語言名稱與圖示雙層檢測)
   */
  function isItemBanishTarget(card, banishList) {
    if (!banishList || banishList.length === 0 || !card) return false;
    const item = getItemIdentity(card);
    const rawName = card.querySelector('.pk-name')?.textContent || '';
    const normName = normalizeTextForMatch(rawName);
    const normFull = normalizeTextForMatch(card.textContent || '');
    const imgSrc = (card.querySelector('.pk-art img')?.src || '').toLowerCase();

    return banishList.some(b => {
      const targetId = String(b).trim();
      if (!targetId) return false;
      const targetLower = targetId.toLowerCase();

      if (item.id && item.id.toLowerCase() === targetLower) {
        return true;
      }

      const dbItem = Array.isArray(RUN_ITEMS_DATABASE) ? RUN_ITEMS_DATABASE.find(x => x.id.toLowerCase() === targetLower) : null;
      if (dbItem) {
        const itZh = normalizeTextForMatch(dbItem.name_zh);
        const itEn = normalizeTextForMatch(dbItem.name_en);
        const itEs = normalizeTextForMatch(dbItem.name_es);

        if (itZh && (normName.includes(itZh) || normFull.includes(itZh))) return true;
        if (itEn && (normName.includes(itEn) || normFull.includes(itEn))) return true;
        if (itEs && (normName.includes(itEs) || normFull.includes(itEs))) return true;

        if (dbItem.icon && (imgSrc.includes('/' + dbItem.icon + '.') || imgSrc.includes('_' + dbItem.icon + '.') || imgSrc.endsWith(dbItem.icon + '.png'))) {
          if (dbItem.icon === '501') {
            if (targetLower === 'p_discovery' && (normFull.includes('descubrimiento') || normFull.includes('discovery') || normFull.includes('尋寶'))) return true;
            if (targetLower === 'p_regen' && (normFull.includes('regeneracion') || normFull.includes('regen') || normFull.includes('回復'))) return true;
          } else {
            return true;
          }
        }
      }

      return (item.name_zh && normalizeTextForMatch(item.name_zh).includes(targetLower)) ||
             (item.name_en && normalizeTextForMatch(item.name_en).includes(targetLower)) ||
             (item.name_es && normalizeTextForMatch(item.name_es).includes(targetLower)) ||
             normName.includes(targetLower) ||
             normFull.includes(targetLower);
    });
  }

  /**
   * 檢查玩家目前是否已裝備神祇 (Deity)
   * 支援 HUD (#runitems) 與選卡面板 (#lu-sockets) 的插槽狀態與神祇圖示全域檢測
   */
  function hasEquippedDeity() {
    // 1. 檢查 HUD 或選卡插槽中的 deity 插槽是否已有裝備 (非 empty)
    const deitySlot = document.querySelector('#runitems [data-item="deity"]:not(.empty), #runitems [data-slot="deity"]:not(.empty), #lu-sockets [data-item="deity"]:not(.empty), #lu-sockets [data-slot="deity"]:not(.empty)');
    if (deitySlot) return true;

    // 2. 備用檢測：檢查是否有神祇圖示 (g_ 開頭之道具圖案) 或屬性
    const deityImg = document.querySelector('#runitems img[src*="runitems/g_"], #runitems img[src*="/g_"], #lu-sockets img[src*="runitems/g_"], #lu-sockets img[src*="/g_"], #runitems [data-item^="g_"], #lu-sockets [data-item^="g_"]');
    if (deityImg) return true;

    // 3. 圖示編號比對：比對目前裝備欄是否含有任一神祇圖示
    const DEITY_ICONS = ['2630', '1530', '1413', '2629', '6599', '6600', '2357', '2410', '2353', '7019', '7058', '1262', '2678'];
    const runImgs = Array.from(document.querySelectorAll('#runitems img, #lu-sockets img'));
    if (runImgs.some(img => img.src && DEITY_ICONS.some(icon => img.src.includes('/' + icon + '.') || img.src.includes('_' + icon + '.')))) {
      return true;
    }

    return false;
  }

  /**
   * 取得玩家目前裝備的神祇 ID (例如 'g_avarice', 'g_bulwark')
   */
  function getEquippedDeityId() {
    const selector = '#runitems [data-item="deity"] img, #runitems [data-slot="deity"] img, #lu-sockets [data-item="deity"] img, #lu-sockets [data-slot="deity"] img, #runitems img, #lu-sockets img';
    const imgs = Array.from(document.querySelectorAll(selector));
    for (const img of imgs) {
      if (!img.src) continue;
      const src = img.src.toLowerCase();
      const match = src.match(/(g_[a-zA-Z0-9_]+)/i);
      if (match) return match[1].toLowerCase();

      if (Array.isArray(RUN_ITEMS_DATABASE)) {
        for (const it of RUN_ITEMS_DATABASE) {
          if (it.slot === 'deity' && it.icon) {
            if (src.includes('/' + it.icon + '.') || src.includes('_' + it.icon + '.') || src.endsWith(it.icon + '.png')) {
              return it.id;
            }
          }
        }
      }
    }
    return null;
  }

  /**
   * 核心卡片權重計分系統
   * 嚴格遵循使用者意志：
   * 1. 勾選了專注技能，不管怎樣都優先選這幾招 (專注基礎分 10,000,000 分，超越任何非專注傳奇卡)
   * 2. 當【級別優先】開啟時：專注技能內部以品質 (傳奇>史詩>稀有>優良>普通) 為第一順位，詞綴為第二順位
   * 3. 當【級別優先】關閉時：專注技能內部以詞綴偏好為第一順位，品質為第二順位
   * 4. 若出現非專注的傳奇技能與普通技能，嚴禁選擇非專注傳奇卡！
   * 5. 關卡寶箱道具：專注道具 10,000,000 分；非專注道具嚴格以階級品質優先 (傳奇>史詩>稀有>優良>普通)！
   */
  function selectBestCardIndex(cards, slotsFull = true) {
    if (cards.length === 0) return 0;
    if (config.cardStrategy === 'first') return 0;

    // 0. 關卡寶箱道具專屬評分判定 (In-Run Items Strategy - 智慧避佔位引擎)
    const isItemPicker = isItemPickerModal(cards) || cards.some(c => isItemCard(c));
    if (isItemPicker) {
      let maxScore = -Infinity;
      let bestIdx = 0;
      const curFocusItems = config.itemSettings?.focus || [];
      const curBanishItems = config.itemSettings?.banish || [];
      const playerHasDeity = hasEquippedDeity();
      const equippedDeityId = getEquippedDeityId();
      const protectDeity = config.neverReplaceDeity !== false;
      const rarityFirst = !!config.prioritizeRarity;

      cards.forEach((card, idx) => {
        const item = getItemIdentity(card);
        const rarity = getCardRarity(card);
        const isFocus = isItemFocusTarget(card, curFocusItems);
        const isBanish = isItemBanishTarget(card, curBanishItems);

        const isDish = item.slot === 'dish' || (item.name_zh && item.name_zh.includes('料理')) || (item.desc && item.desc.includes('料理')) || (card.textContent || '').toLowerCase().includes('plato');
        const isDeity = item.slot === 'deity' || (item.name_zh && item.name_zh.includes('神祇')) || (card.textContent || '').toLowerCase().includes('deity') || (card.textContent || '').toLowerCase().includes('deidad');

        // 是否為「替換現有神祇」之卡片 (身上已有神祇，且該卡片不是同一位神祇)
        const isReplacementDeity = isDeity && playerHasDeity && (!equippedDeityId || !item.id || equippedDeityId !== item.id.toLowerCase());

        let score = 0;
        if (protectDeity && isReplacementDeity) {
          // 🚫 玩家開啟「不要替換神祇」且已裝備神祇：禁止替換，分數降至極低負分 (-10,000,000 分)
          // 確保選卡引擎優先選擇其他藥水、秘藥、料理或祝福，防止如貪欲之神被覆蓋洗掉
          score = -10000000;
        } else if (isBanish) {
          // 🚫 放逐名單中的道具：負分避免挑選
          score = -10000000;
        } else if (isFocus) {
          // 🎯 專注道具：最高階層 (10,000,000 分起跳)，保證超越任何非專注道具
          // 當級別優先開啟時，高等級專注道具優先 (傳奇 +400,000, 史詩 +300,000 ...)
          const baseFocus = 10000000;
          score = baseFocus + (rarityFirst ? rarity * 100000 : rarity * 1000);
        } else {
          // ⭐ 非專注道具評分：嚴格以【道具品質/階級】為最高順位！
          // 徹底解決使用者反應「有級別更好的道具他也不選」的問題
          // 傳奇(4) = 80,000分, 史詩(3) = 60,000分, 稀有(2) = 40,000分, 優良(1) = 20,000分, 普通(0) = 0分
          const rarityTierScore = rarity * 20000;

          // 同階級微調順位 (Tie-breaker)：
          // 神祇 (尚未裝備神祇且開啟優先神祇時加權) > 祝福 > 秘藥/藥水 > 料理
          let slotBonus = 500;
          if (isDeity && !playerHasDeity) {
            slotBonus = config.prioritizeDeity ? 10000 : 3000;
          } else if (item.slot === 'blessing') {
            slotBonus = 2000;
          } else if (item.slot === 'elixir' || item.slot === 'potion') {
            slotBonus = 1500;
          } else if (isDish) {
            slotBonus = 800;
          }

          score = rarityTierScore + slotBonus;
        }

        if (score > maxScore) {
          maxScore = score;
          bestIdx = idx;
        }
      });
      return bestIdx;
    }

    const curJobCfg = getJobConfig(config.selectedJob);
    const curFocusList = curJobCfg.focus || [];
    const curBanishList = curJobCfg.banish || [];

    let maxScore = -Infinity;
    let bestIdx = 0;

    cards.forEach((card, idx) => {
      const text = (card.textContent || '').toLowerCase();
      const name = card.querySelector('.pk-name')?.textContent?.trim() || '';
      const rarity = getCardRarity(card);
      const category = getSkillCardCategory(card, curFocusList, curBanishList, slotsFull);
      const affixScore = getCardAffixScore(text, name); // 0 ~ 800

      // 情境 7：針對同定義技能（例如同為優先或同為正常），先比級別（品質），同級別再比詞綴偏好
      // 1 級別差 = 10,000 分，遠大於詞綴加權 (最高 800 分)，精準保證品質優先，同品質比詞綴！
      const subScore = rarity * 10000 + affixScore;

      let score = 0;

      if (!slotsFull) {
        // ==========================================
        // 【狀況 A】：技能槽未選滿 (槽位 < 4)
        // 核心方針：必須絕對優先填滿技能槽！
        // 1. 若卡片為新技能 (.pk-ribbon) 或開槽技能：最高優先級 (50,000,000 分階層)！
        // 2. 專注技能 (preferred)：超高優先 (20,000,000 分階層)
        // 3. 正常技能 (normal)：次之 (10,000,000 分階層)
        // 4. 不選技能 (excluded)：墊底負分 (-10,000,000 分)
        // ==========================================
        const hasRibbon = !!card.querySelector('.pk-ribbon') || (card.textContent || '').includes('Nuevo') || (card.textContent || '').includes('新');
        if (hasRibbon && category !== 'excluded') {
          score = 50000000 + (category === 'preferred' ? 5000000 : 0) + subScore; // 🌟 優先選新技能開槽填滿 4 格！
        } else if (category === 'preferred') {
          score = 20000000 + subScore;
        } else if (category === 'normal') {
          score = 10000000 + subScore;
        } else {
          score = -10000000 + rarity * 10; // 不選技能墊底
        }
      } else {
        // ==========================================
        // 【狀況 B】：技能槽已選滿 (槽位 = 4) ➔ 情境 3 & 4
        // 核心方針：全力追核心優先，無視級別！
        // 出現優先必選優先 (普通優先 > 傳奇正常)；無優先時選最優正常；剔除不選
        // ==========================================
        if (category === 'preferred') {
          score = 10000000 + subScore; // 優先技能壓倒性第一 (10,000,000 分階層，普通優先 10,000,000 > 傳奇正常 1,040,000)
        } else if (category === 'normal') {
          score = 1000000 + subScore;  // 無優先時選擇正常技能 (1,000,000 分階層)
        } else {
          score = -10000000 + rarity * 10; // 不選技能墊底 (-10,000,000 分)
        }
      }

      if (score > maxScore) {
        maxScore = score;
        bestIdx = idx;
      }
    });

    return bestIdx;
  }

  function clearPickerRetry() {
    if (pickerRetryTimer) {
      clearInterval(pickerRetryTimer);
      pickerRetryTimer = null;
    }
  }

  /**
   * 多軌並行發送選卡事件 (Focus + Safe Onclick + Click fallback + Back Yes)
   * 確保穿透遊戲內部的動畫保護鎖
   */
  function dispatchCardSelection(targetCard, cardIndex, totalCards) {
    if (!targetCard || isDecoyElement(targetCard)) return;

    try {
      targetCard.focus();

      // 計算卡片幾何坐標並給予安全的隨機偏移（偏離中心 15~35px），徹底免疫遊戲 Zv++ (幾何中心 1px 機器人點擊計數)
      let safeClientX = 100;
      let safeClientY = 100;
      try {
        if (typeof targetCard.getBoundingClientRect === 'function') {
          const rect = targetCard.getBoundingClientRect();
          const offsetX = (rect.width * 0.5) + (Math.random() > 0.5 ? 1 : -1) * (15 + Math.floor(Math.random() * 20));
          const offsetY = (rect.height * 0.5) + (Math.random() > 0.5 ? 1 : -1) * (15 + Math.floor(Math.random() * 25));
          safeClientX = Math.round(rect.left + offsetX);
          safeClientY = Math.round(rect.top + offsetY);
        }
      } catch (e) {}

      // 安全 mock 事件物件：遊戲內部 onclick 會首先執行 Jq(z, A)，存取 z.isTrusted
      // 若調用 onclick() 未傳參數，會拋出 TypeError: Cannot read properties of undefined (reading 'isTrusted')
      // 傳入 isTrusted: false 可安全讓 Jq 提前返回，順利執行後續 E(q) 選卡邏輯，且絕不向 window 冒泡！
      const safeEvent = {
        isTrusted: false,
        bubbles: false,
        cancelable: true,
        detail: 1,
        pointerType: 'mouse',
        clientX: safeClientX,
        clientY: safeClientY,
        stopPropagation: () => {},
        preventDefault: () => {}
      };

      if (typeof targetCard.onclick === 'function') {
        try {
          targetCard.onclick(safeEvent);
        } catch (callErr) {
          console.warn('[RO Controller] targetCard.onclick 呼叫例外，執行點擊降級:', callErr);
          targetCard.click();
        }
      } else {
        targetCard.dispatchEvent(new PointerEvent('pointerdown', { bubbles: false, cancelable: true }));
        targetCard.dispatchEvent(new PointerEvent('pointerup', { bubbles: false, cancelable: true }));
        targetCard.click();
      }
    } catch (e) {
      console.warn('[RO Controller] 點擊卡片例外:', e);
    }

    // 🛡️ 安全防護：徹底移除 window.dispatchEvent(KeyboardEvent Digit)
    // 遊戲局內設有全域鍵盤監聽器 Zq()，當偵測到合成數字鍵累計達到 10 次 (++ZS === 10)，會直接觸發 Lq() 進入 7 天小黑屋！
    // 點擊 targetCard 原生 onclick 已足夠完成選卡，絕不向 window 派發合成數字鍵。

    // 若有翻面確認按鈕，一併點擊確認
    const yesBtn = targetCard.closest('.pk-slot')?.querySelector('[data-yes]') || document.querySelector('#pk-cards [data-yes]');
    if (yesBtn && !isDecoyElement(yesBtn)) {
      try {
        if (typeof yesBtn.onclick === 'function') {
          yesBtn.onclick({ stopPropagation: () => {} });
        } else {
          yesBtn.click();
        }
      } catch (e) {}
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
    }
  }


  /**
   * 判定目前 #picker 是否為「Lv 20 技能神祇 (Skill Deity)」選擇視窗
   * 嚴格區隔寶箱內的裝備型神祇 (例如堡壘神祇)，避免互相干擾
   */
  function isSkillDeityScreen(cards) {
    const pickerTitle = (document.getElementById('pk-title')?.textContent || '').toLowerCase();
    const pickerSub = (document.getElementById('pk-sub')?.textContent || '').toLowerCase();
    const luSockets = (document.getElementById('lu-sockets')?.textContent || '').toLowerCase();

    // 若標題為寶箱或插槽列為道具，必非 Lv 20 技能神祇
    if (pickerTitle.includes('寶箱') || pickerTitle.includes('chest') || pickerTitle.includes('cofre') ||
        luSockets.includes('道具') || luSockets.includes('objetos')) {
      return false;
    }

    if (pickerTitle.includes('elige tu deity') || pickerTitle.includes('choose your deity') ||
        pickerTitle.includes('選擇你的神祇') || pickerTitle.includes('選擇神祇') ||
        pickerTitle.includes('deity') ||
        pickerSub.includes('solo una: sube un rango') || pickerSub.includes('sube un rango cada')) {
      return true;
    }

    if (Array.isArray(cards) && cards.length > 0) {
      return cards.some(c => {
        const b = (c.querySelector('.pk-badge')?.textContent || '').toLowerCase();
        const n = (c.querySelector('.pk-name')?.textContent || '').toLowerCase();
        return b.includes('deity') || b.includes('神祇') || n.includes('deity') || n.includes('神祇');
      });
    }
    return false;
  }

  /**
   * 精準比對 Lv 20 技能神祇偏好卡片：
   * 1. 優先比對當前職業設定，若為二轉職業且尚未設定則自動回退參考對應一轉基礎職業之順位。
   * 2. 僅以卡片標題 (.pk-name，移除 Deity/神祇 後綴) 與英文別名進行比對，嚴禁搜尋技能敘述 (.pk-lines)，
   *    徹底杜絕例如「霸體 Deity」敘述內提到「挑釁」而被誤選的 Bug！
   */
  function findPreferredDeityCard(cards, jobKey) {
    if (!Array.isArray(cards) || cards.length === 0) return { card: null, index: 0, matchedPref: null };

    let prefList = getSkillDeityPreferences(jobKey);
    if ((!prefList || prefList.length === 0) && JOB_DATABASE[jobKey]?.base) {
      prefList = getSkillDeityPreferences(JOB_DATABASE[jobKey].base);
    }

    const allJobSkills = getJobSkills(jobKey);

    for (const prefSkill of prefList) {
      const skillObj = allJobSkills.find(s => s.name === prefSkill || s.en === prefSkill);
      const normPrefZh = normalizeTextForMatch(prefSkill).replace(/\s+/g, '');
      const normPrefEn = skillObj?.en ? normalizeTextForMatch(skillObj.en).replace(/\s+/g, '') : '';
      const isBasicAttackPref = prefSkill === '普通攻擊' || prefSkill === '攻擊' ||
        normPrefZh === '普通攻擊' || normPrefZh === '攻擊' ||
        normPrefZh === 'basicattack' || normPrefZh === 'attack' || normPrefZh === 'ataque';

      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const rawName = (card.querySelector('.pk-name')?.textContent || '').trim();
        const rawText = card.textContent || '';
        // 僅清理卡片名稱本身，移除 Deity / 神祇 / Deidad 等後綴字樣
        const strippedName = rawName.replace(/\bdeity\b|神祇|deidad/gi, '').trim();
        const normCleanName = normalizeTextForMatch(strippedName).replace(/\s+/g, '');

        if (isBasicAttackPref) {
          const isBasicMatch = isBasicAttackCard(rawText, rawName, card) ||
            normCleanName === '攻擊' || normCleanName === '普通攻擊' ||
            normCleanName === '普攻' || normCleanName === 'attack' ||
            normCleanName === 'basicattack' || normCleanName === 'ataque' ||
            normCleanName.startsWith('攻擊') || normCleanName.startsWith('普通攻擊') ||
            normCleanName.startsWith('attack') || normCleanName.startsWith('basicattack') ||
            normCleanName.startsWith('ataque');
          if (isBasicMatch) {
            return { card, index: i, matchedPref: prefSkill };
          }
        } else {
          // 雙向模糊比對：支援 "狂擊 (Bash)"、"狂擊"、"Bash" 等格式與卡片名稱互相包含
          const prefTokens = [normPrefZh, normPrefEn];
          const parenMatch = String(prefSkill).match(/^([^\(（]+)[\(（]([^\)）]+)[\)）]/);
          if (parenMatch) {
            prefTokens.push(normalizeTextForMatch(parenMatch[1]).replace(/\s+/g, ''));
            prefTokens.push(normalizeTextForMatch(parenMatch[2]).replace(/\s+/g, ''));
          }
          const isFuzzyHit = prefTokens.some(t => t && t.length >= 2 && normCleanName && (normCleanName.includes(t) || t.includes(normCleanName)));
          if (isFuzzyHit) {
            return { card, index: i, matchedPref: prefSkill };
          }
        }
      }
    }

    return { card: cards[0], index: 0, matchedPref: null };
  }

  function executeCardPick(isFirstAttempt = false) {
    try {
      const picker = document.getElementById('picker');
      if (!picker || picker.classList.contains('hidden')) {
        clearPickerRetry();
        isPickingCard = false;
        pickedActionAttempts.clear();
        cardPickerOpenedAt = 0;
        syncStealthCardPickerUI(false);
        return;
      }

      const confirmYes = document.querySelector('#pk-cards [data-yes]') || document.querySelector('#picker [data-yes]');
      if (confirmYes && !confirmYes.classList.contains('hidden')) {
        updateStatus('🃏 偵測到替換詢問，點擊確認...');
        if (typeof confirmYes.onclick === 'function') {
          confirmYes.onclick({ stopPropagation: () => {} });
        } else {
          confirmYes.click();
        }
        return;
      }

      const cards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
      if (cards.length === 0) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
        return;
      }

      // 當前職業技能策略 (使用安全函式防呆)
      const curJobCfg = getJobConfig(config.selectedJob);
      const curFocusList = curJobCfg.focus || [];
      const curBanishList = curJobCfg.banish || [];
      const hasFocusConfigured = curFocusList.length > 0;
      const fillSlotsFirst = !!config.banishOnlyWhenSlotsFull;
      const isActualSlotsFull = areSkillSlotsFull();
      const slotsFull = fillSlotsFirst ? isActualSlotsFull : (isActualSlotsFull || isFocusBuildFormed(curFocusList));

      const pickerTitle = (document.getElementById('pk-title')?.textContent || '').toLowerCase();
      const pickerSub = (document.getElementById('pk-sub')?.textContent || '').toLowerCase();
      const isSkillDeityPicker = isSkillDeityScreen(cards);

      // 👑 國際版專屬：技能神祇加冕 (Skill Deity Selection at Lv 20)
      if (isSkillDeityPicker) {
        const deityMatch = findPreferredDeityCard(cards, config.selectedJob);
        const chosenDeityCard = deityMatch.card;
        const chosenDeityIdx = deityMatch.index;

        if (chosenDeityCard) {
          const deityCardName = chosenDeityCard.querySelector('.pk-name')?.textContent?.trim() || `#${chosenDeityIdx + 1}`;
          const matchNote = deityMatch.matchedPref ? `👑 核心技能神祇加冕 (命中: ${deityMatch.matchedPref})` : '👑 核心技能神祇加冕 (無指定命中，保底首張)';
          recordPickHistory('deity', cards, chosenDeityIdx, chosenDeityCard, [matchNote]);
          updateStatus(`👑 國際版：為技能 [${deityCardName}] 加冕專屬神祇！`);
          console.log(`[RO Controller] 👑 Lv20 神祇選擇: [${deityCardName}] (索引: ${chosenDeityIdx}, 命中偏好: ${deityMatch.matchedPref || '保底第1張'})`);
          dispatchCardSelection(chosenDeityCard, chosenDeityIdx, cards.length);

          // 同樣啟動確認重試計時器，確保點擊成功關閉並重置 isPickingCard，避免看門狗逾時誤觸 cards[0]
          clearPickerRetry();
          let deityAttempts = 0;
          pickerRetryTimer = setInterval(() => {
            deityAttempts++;
            const p = document.getElementById('picker');
            if (!p || p.classList.contains('hidden') || deityAttempts > 10) {
              clearPickerRetry();
              isPickingCard = false;
              pickedActionAttempts.clear();
              cardPickerOpenedAt = 0;
              if (p && p.classList.contains('hidden')) {
                config.stats.cardsPicked++;
                saveConfig();
                updateUIStats();
                updateStatus(`✅ 神祇加冕完成: [${deityCardName}]`);
              }
              return;
            }
            const curCards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
            const retryCard = curCards[chosenDeityIdx] || curCards[0];
            if (retryCard) {
              dispatchCardSelection(retryCard, chosenDeityIdx, curCards.length);
            }
          }, 300);
          return;
        }
      }

      const isItemTypePicker = isItemPickerModal(cards) || cards.some(c => isItemCard(c));

      // ==========================================
      // 【步驟 1】：優先專注行為 (Focus Action) ➔ 情境 5
      // 規則：只要出現優先的技能就先專注它！(Focus ×3 出現率)
      // 支援關卡道具與職業技能專注
      // ==========================================
      if (isItemTypePicker) {
        const curFocusItems = config.itemSettings?.focus || [];
        for (let i = 0; i < cards.length; i++) {
          const card = cards[i];
          const cardName = card.querySelector('.pk-name')?.textContent?.trim() || `#${i + 1}`;
          if (isItemFocusTarget(card, curFocusItems)) {
            const focusBtn = findFocusButton(card, pickedActionAttempts);
            if (focusBtn && !focusBtn.disabled && !focusBtn.classList.contains('disabled')) {
              const actId = focusBtn.getAttribute('data-act') || `f_item_${i}`;
              const actKey = `${actId}_${cardName}`;
              pickedActionAttempts.add(actKey);
              config.stats.focusedItems = (config.stats.focusedItems || 0) + 1;
              saveConfig();
              updateUIStats();
              updateStatus(`⭐ 執行道具專注: [${cardName}] (Focus ×3 出現率)`);
              console.log(`[RO Controller] 觸發道具專注特權 (Focus): [${cardName}]`);
              currentPickActions.push(`⭐ 專注道具: [${cardName}]`);
              cardPickerOpenedAt = performance.now();
              triggerActionButton(focusBtn);
              setTimeout(() => {
                executeCardPick(false);
              }, 820);
              return;
            }
          }
        }
      } else {
        // 職業技能：只要出現【優先】技能且尚未專注，立刻點擊 Focus (情境 5)
        for (let i = 0; i < cards.length; i++) {
          const card = cards[i];
          const cardName = card.querySelector('.pk-name')?.textContent?.trim() || `#${i + 1}`;
          const idInfo = getCardSkillIdentity(card);

          if (isCardFocusTarget(card, curFocusList, curBanishList)) {
            const focusBtn = findFocusButton(card, pickedActionAttempts);
            if (focusBtn && !focusBtn.disabled && !focusBtn.classList.contains('disabled')) {
              const actId = focusBtn.getAttribute('data-act') || `f_${i}`;
              const actKey = `${actId}_${cardName}`;
              pickedActionAttempts.add(actKey);
              config.stats.focusedSkills = (config.stats.focusedSkills || 0) + 1;
              saveConfig();
              updateUIStats();
              const cloneTag = idInfo.isColdClone ? ` (克隆自 ${idInfo.originalSkill})` : '';
              updateStatus(`⭐ 執行技能專注: [${cardName}]${cloneTag} (Focus ×3 出現率)`);
              console.log(`[RO Controller] 觸發技能專注特權 (Focus): [${cardName}]${cloneTag}`);
              currentPickActions.push(`⭐ 優先專注: [${cardName}]${cloneTag}`);
              cardPickerOpenedAt = performance.now();
              triggerActionButton(focusBtn);
              setTimeout(() => {
                executeCardPick(false);
              }, 820);
              return;
            }
          }
        }
      }

      // ==========================================
      // 【步驟 2】：三不選全刷 (Reroll All) ➔ 情境 1 & 6
      // 規則：如果技能出現三個不選的技能，則進行重刷全部，不再進行單刷
      // ==========================================
      if (!isItemTypePicker && cards.length > 0) {
        const allExcluded = cards.every(c => getSkillCardCategory(c, curFocusList, curBanishList, slotsFull) === 'excluded');
        if (allExcluded) {
          const deckSig = cards.map(c => c.querySelector('.pk-name')?.textContent?.trim() || '').join('_');
          const rerollDeckBtn = findRerollDeckButton(pickedActionAttempts, deckSig);
          if (rerollDeckBtn && !rerollDeckBtn.disabled && !rerollDeckBtn.classList.contains('disabled')) {
            const actId = rerollDeckBtn.getAttribute('data-act') || 'reroll_deck';
            const actKey = `${actId}_${deckSig}`;
            pickedActionAttempts.add(actKey);
            updateStatus('🎲 偵測到三張皆為不選技能！執行整副重刷 (Reroll All)...');
            console.log('[RO Controller] 觸發整副重刷 (情境 1: 三不選全刷)');
            currentPickActions.push('🎲 整副重刷 (三不選)');
            cardPickerOpenedAt = performance.now();
            triggerActionButton(rerollDeckBtn);
            setTimeout(() => {
              executeCardPick(false);
            }, 850);
            return;
          }
        }
      }

      // 【步驟 2.5】：道具無優先時重抽 (Item Reroll)
      // 規則：道具選卡沒出現優先道具，先單張重抽非優先卡，單張用完再整副重抽
      if (isItemTypePicker && config.autoRerollCards && cards.length > 0) {
        const curFocusItems = config.itemSettings?.focus || [];
        const hasFocusItem = cards.some(c => isItemFocusTarget(c, curFocusItems));
        if (!hasFocusItem && curFocusItems.length > 0) {
          for (let i = 0; i < cards.length; i++) {
            const card = cards[i];
            const cardName = card.querySelector('.pk-name')?.textContent?.trim() || `#${i + 1}`;
            const rerollBtn = findRerollCardButton(card, pickedActionAttempts);
            if (rerollBtn && !rerollBtn.disabled && !rerollBtn.classList.contains('disabled')) {
              const actId = rerollBtn.getAttribute('data-act') || `r_item_${i}`;
              pickedActionAttempts.add(`${actId}_${cardName}`);
              updateStatus(`🎲 無優先道具，單張重抽: [${cardName}]`);
              currentPickActions.push(`🎲 道具單張重抽: [${cardName}]`);
              cardPickerOpenedAt = performance.now();
              triggerActionButton(rerollBtn);
              setTimeout(() => { executeCardPick(false); }, 820);
              return;
            }
          }
          if (config.autoRerollAllAfterSingle) {
            const deckSig = cards.map(c => c.querySelector('.pk-name')?.textContent?.trim() || '').join('_');
            const rerollDeckBtn = findRerollDeckButton(pickedActionAttempts, deckSig);
            if (rerollDeckBtn && !rerollDeckBtn.disabled && !rerollDeckBtn.classList.contains('disabled')) {
              const actId = rerollDeckBtn.getAttribute('data-act') || 'reroll_deck';
              pickedActionAttempts.add(`${actId}_${deckSig}`);
              updateStatus('🎲 無優先道具且單張重抽用完，整副重抽...');
              currentPickActions.push('🎲 道具整副重抽');
              cardPickerOpenedAt = performance.now();
              triggerActionButton(rerollDeckBtn);
              setTimeout(() => { executeCardPick(false); }, 850);
              return;
            }
          }
        }
      }

      // ==========================================
      // 【步驟 3】：放逐行為 (Banish Action) ➔ 情境 4
      // 規則：如果技能已滿，但是沒有看到優先（只出現三個普通/不選），則放逐其一，等候刷新，如果還是沒有優先技能再次放逐
      // ==========================================
      if (isItemTypePicker) {
        const curBanishItems = config.itemSettings?.banish || [];
        for (let i = 0; i < cards.length; i++) {
          const card = cards[i];
          const cardName = card.querySelector('.pk-name')?.textContent?.trim() || `#${i + 1}`;
          if (isItemBanishTarget(card, curBanishItems)) {
            const banishBtn = findBanishButton(card, pickedActionAttempts);
            if (banishBtn && !banishBtn.disabled && !banishBtn.classList.contains('disabled')) {
              const actId = banishBtn.getAttribute('data-act') || `b_item_${i}`;
              const actKey = `${actId}_${cardName}`;
              pickedActionAttempts.add(actKey);
              config.stats.banishedItems = (config.stats.banishedItems || 0) + 1;
              saveConfig();
              updateUIStats();
              updateStatus(`🚫 自動放逐關卡道具: [${cardName}]，等待換抽新卡...`);
              console.log(`[RO Controller] 觸發道具放逐特權: [${cardName}]`);
              currentPickActions.push(`🚫 放逐道具: [${cardName}]`);
              cardPickerOpenedAt = performance.now();
              triggerActionButton(banishBtn);
              setTimeout(() => {
                executeCardPick(false);
              }, 820);
              return;
            }
          }
        }
      } else if (slotsFull && areSkillSlotsFull()) {
        // 🚨 嚴格限制：僅在技能槽【4 格真正完全填滿】後，才允許放逐不選技能以濾出專注技能！
        const hasPreferredCard = cards.some(c => getSkillCardCategory(c, curFocusList, curBanishList, slotsFull) === 'preferred');
        if (!hasPreferredCard) {
          // 僅針對明確列在「不選 (excluded)」名單中的技能執行放逐，絕不放逐未選滿的正常技能或誤按重抽！
          let targetBanishCard = null;
          let targetBanishBtn = null;
          let targetCardName = '';

          for (let i = 0; i < cards.length; i++) {
            const card = cards[i];
            if (getSkillCardCategory(card, curFocusList, curBanishList, slotsFull) === 'excluded') {
              const bBtn = findBanishButton(card, pickedActionAttempts);
              if (bBtn && !bBtn.disabled && !bBtn.classList.contains('disabled')) {
                targetBanishCard = card;
                targetBanishBtn = bBtn;
                targetCardName = card.querySelector('.pk-name')?.textContent?.trim() || `#${i + 1}`;
                break;
              }
            }
          }

          if (targetBanishBtn) {
            const actId = targetBanishBtn.getAttribute('data-act') || 'b_filter';
            const actKey = `${actId}_${targetCardName}`;
            pickedActionAttempts.add(actKey);
            config.stats.banishedSkills = (config.stats.banishedSkills || 0) + 1;
            saveConfig();
            updateUIStats();
            updateStatus(`🚫 技能槽已全滿且無優先技能，放逐不選技能 [${targetCardName}]...`);
            console.log(`[RO Controller] 觸發滿槽放逐濾牌 (情境 4): [${targetCardName}]`);
            currentPickActions.push(`🚫 放逐濾牌: [${targetCardName}]`);
            cardPickerOpenedAt = performance.now();
            triggerActionButton(targetBanishBtn);
            setTimeout(() => {
              executeCardPick(false);
            }, 820);
            return;
          }
        }
      }
      // ==========================================
      // 【步驟 4】：挑選最佳卡片並點擊選取
      // 使用者規則：
      // 1. 勾選了專注，不管怎樣都是選這幾招/道具！
      // 2. 當級別優先開啟時，專注內部品質優先；當級別優先關閉時，專注內部詞綴偏好優先
      // 3. 非專注的傳奇技能絕對不選！非專注道具則依品質高低優先選擇！
      // ==========================================
      const chosenIndex = selectBestCardIndex(cards, slotsFull);
      const targetCard = cards[chosenIndex] || cards[0];
      const cardName = targetCard.querySelector('.pk-name')?.textContent?.trim() || `#${chosenIndex + 1}`;
      const rarity = getCardRarity(targetCard);
      const rarityText = RARITY_NAMES[rarity] || '普通';
      const idInfo = getCardSkillIdentity(targetCard);
      const itemInfo = isItemTypePicker ? getItemIdentity(targetCard) : null;
      const cloneNote = isItemTypePicker
        ? (itemInfo?.name_zh ? ` [${itemInfo.name_zh}]` : '')
        : (idInfo.isColdClone ? ` (克隆: ${idInfo.originalSkill})` : '');

      updateStatus(`🃏 正在選卡: [${cardName}]${cloneNote} (${rarityText}) (第 ${chosenIndex + 1}/${cards.length} 張)`);
      console.log(`[RO Controller] 最終選卡: [${cardName}]${cloneNote} (級別: ${rarityText}, 索引: ${chosenIndex})`);

      // 判斷選卡類型 (技能 / 寶箱道具 / 劇情裝備) 並寫入歷史紀錄庫
      const rawPickerTitle = document.getElementById('pk-title')?.textContent?.trim() || '';
      let pickType = 'skill';
      if (isItemTypePicker || rawPickerTitle.includes('Cofre') || rawPickerTitle.includes('Chest') || pickerTitle.includes('寶箱') || pickerTitle.includes('Objetos')) {
        pickType = 'chest';
      } else if (rawPickerTitle.includes('historia') || rawPickerTitle.includes('劇情') || pickerTitle.includes('story')) {
        pickType = 'story';
      }
      recordPickHistory(pickType, cards, chosenIndex, targetCard, currentPickActions);
      currentPickActions = [];

      // 多軌並行觸發選卡事件 (Click + Pointer + Keydown Digit + Enter)
      dispatchCardSelection(targetCard, chosenIndex, cards.length);

      // 選卡後的確認機制（防止網路延遲造成選卡未關閉）
      clearPickerRetry();
      let attempts = 0;
      pickerRetryTimer = setInterval(() => {
        attempts++;
        const p = document.getElementById('picker');
        if (!p || p.classList.contains('hidden') || attempts > 10) {
          clearPickerRetry();
          isPickingCard = false;
          pickedActionAttempts.clear();
          cardPickerOpenedAt = 0;
          if (p && p.classList.contains('hidden')) {
            config.stats.cardsPicked++;
            saveConfig();
            updateUIStats();
            updateStatus(`✅ 選卡成功: [${cardName}]${cloneNote} (${rarityText})`);
          }
          return;
        }

        // 若 300ms 後卡片視窗還未關閉，嘗試再次多軌點選卡片或按鍵
        const curCards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
        const c = curCards[chosenIndex] || curCards[0];
        if (c) {
          dispatchCardSelection(c, chosenIndex, curCards.length);
        }

        // 若嘗試 4 次以上仍未關閉（超過 1.2 秒），啟動強選保底
        if (attempts >= 4) {
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
          window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
          const anyYes = document.querySelector('[data-yes]');
          if (anyYes) try { anyYes.click(); } catch (e) {}
        }
      }, 300);
    } catch (err) {
      console.error('[RO Controller] executeCardPick 發生例外錯誤:', err);
      // 例外自救：重設狀態防止永久死鎖
      isPickingCard = false;
      clearPickerRetry();
      const curCards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
      const anyCard = curCards[0];
      if (anyCard) {
        recordPickHistory('skill', curCards, 0, anyCard, ['🚨 例外救援保底']);
        dispatchCardSelection(anyCard, 0, 1);
      }
    }
  }

  /**
   * 同步選卡介面 (#picker) 的隱藏/顯示狀態
   * 遵循程式碼完整性與擴充原則，獨立抽離函式處理
   */
  function syncStealthCardPickerUI(hide) {
    // 隱藏選卡介面功能已移除，確保選卡介面一律正常可見
    const picker = document.getElementById('picker');
    if (!picker) return;
    if (picker.classList.contains('ro-stealth-hide')) {
      picker.classList.remove('ro-stealth-hide');
    }
  }

    // ==========================================
  // 7.0 官方原生自動輔助功能同步 (Native Game Automations Sync)
  // ==========================================
  let lastNativeSyncAt = 0;

  /**
   * 檢查台版 HANS 本局是否已啟用原生「我很強，自動選」
   * (一旦於本局啟用，遊戲會在 body 掛載 fp-auto、HUD 出現 #fp-chip，並鎖定 #fp-check-auto)
   */
  function isHansAutoPickArmed() {
    if (document.body && document.body.classList.contains('fp-auto')) return true;
    const fpChip = document.getElementById('fp-chip');
    if (fpChip && !fpChip.classList.contains('hidden') && fpChip.style.display !== 'none' && fpChip.offsetWidth > 0) return true;
    const fpCheckAuto = document.getElementById('fp-check-auto');
    if (fpCheckAuto && fpCheckAuto.disabled && fpCheckAuto.checked) return true;
    return false;
  }

  /**
   * 處理台版 HANS 原生「我很強，自動選」二次確認視窗 (#fp-confirm / #fp-yes)
   * 當勾選 #fp-auto 或 #fp-check-auto 後會彈出該視窗；若已啟用 hansAutoPick 則自動點擊 #fp-yes 確認。
   * @returns {boolean} 若目前正顯示確認視窗 (含已處理) 回傳 true
   */
  function handleHansAutoPickConfirm() {
    const fpConfirm = document.getElementById('fp-confirm');
    const fpYes = document.getElementById('fp-yes');
    if (!fpConfirm || fpConfirm.classList.contains('hidden') || fpConfirm.style.display === 'none' || fpConfirm.offsetWidth === 0) {
      return false;
    }

    if (config.hansAutoPick && fpYes) {
      if (typeof fpYes.onclick === 'function') {
        fpYes.onclick({ stopPropagation: () => {} });
      } else {
        fpYes.click();
      }
      console.log('[RO Controller] 🎲 已自動確認台版原生「我很強，自動選」(#fp-yes)');
    }
    return true;
  }

  /**
   * 同步台版 HANS 原生「我很強，自動選」(#fp-auto / #fp-check-auto) 並自動完成二次確認彈窗
   */
  function syncHansAutoPickOption() {
    // 若二次確認彈窗 (#fp-confirm) 正在顯示，優先處理點擊 #fp-yes（若未啟用自動選則交由玩家手動決定）
    if (handleHansAutoPickConfirm()) return;

    // 若本局已經啟用自動選，遊戲仍會將 #fp-auto 重設為未勾選，故直接略過避免重複派發 change
    if (isHansAutoPickArmed()) return;

    // 僅在啟用自動選且處於戰鬥/選卡/暫停狀態時才主動觸發，避免大廳或結算時無效派發
    if (!config.hansAutoPick) return;
    if (currentGameState !== 'IN_COMBAT' && currentGameState !== 'CARD_PICKER' && currentGameState !== 'PAUSED') return;

    // 若目前正處於 Lv 20 技能神祇挑選畫面，保留腳本/手動挑選空間，不觸發確認彈窗覆蓋畫面
    const picker = document.getElementById('picker');
    if (picker && !picker.classList.contains('hidden')) {
      const visibleCards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
      if (isSkillDeityScreen(visibleCards)) return;
    }

    const targets = [
      { input: document.getElementById('fp-auto'), wrapper: document.getElementById('fp-auto-l') },
      { input: document.getElementById('fp-check-auto'), wrapper: document.getElementById('fp-row-auto') }
    ];

    for (const { input, wrapper } of targets) {
      if (!input || input.disabled || input.checked) continue;
      // 遊戲僅在具備開啟資格（已通關該章節周目且非無盡/劇情/PVP）時移除 wrapper 的 hidden class
      if (wrapper && wrapper.classList.contains('hidden')) continue;

      input.checked = true;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      // change 事件會同步彈出 #fp-confirm，立即點擊 #fp-yes 完成確認
      handleHansAutoPickConfirm();
      break;
    }
  }

  /**
   * 同步遊戲原生提供的自動化與顯示控制項 (國際版 & 台版 HANS)
   * 包含選卡橫條 (#fp-bar)、暫停面板 (#sv-pause, #fp-pause, #lu-pause) 等
   */
  function syncNativeGameOptions() {
    // 🇹🇼 台版 HANS 二次確認視窗即時處理 (不受 350ms 節流延遲)
    if (IS_HANS_SERVER && handleHansAutoPickConfirm()) return;

    const now = performance.now();
    if (now - lastNativeSyncAt < 350) return; // 避免頻繁 DOM 查詢
    lastNativeSyncAt = now;

    try {
      if (IS_HANS_SERVER) {
        // --- 🇹🇼 台版 (HANS) 原生控制項同步 ---
        // 0. 我很強，自動選 (#fp-auto / #fp-check-auto) 與二次確認視窗 (#fp-confirm / #fp-yes)
        syncHansAutoPickOption();

        // 1. 選卡畫面橫條 (#fp-bar)
        const fpFast = document.getElementById('fp-fast');
        if (fpFast && fpFast.checked !== !!config.hansFastFlip) {
          fpFast.checked = !!config.hansFastFlip;
          fpFast.dispatchEvent(new Event('change', { bubbles: true }));
        }

        // 2. ESC 暫停面板與保存選卡/寶箱控制項
        const svCheck = document.getElementById('sv-check'); // 保存升級選卡
        // 若使用者選擇「技能累積 / 全部累積」或勾選「保存升級選卡」，皆於台版自動啟用 #sv-check
        const wantSaveCards = !!config.hansSaveCards || isSkillAccumulateMode();
        if (svCheck && svCheck.checked !== wantSaveCards) {
          svCheck.checked = wantSaveCards;
          svCheck.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const svCheckCh = document.getElementById('sv-check-ch'); // 保存寶箱
        // 若使用者選擇「寶箱累積 / 全部累積」或勾選「保存寶箱」，皆於台版自動啟用 #sv-check-ch
        const wantSaveChests = !!config.hansSaveChests || isChestAccumulateMode();
        if (svCheckCh && svCheckCh.checked !== wantSaveChests) {
          svCheckCh.checked = wantSaveChests;
          svCheckCh.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const fpCheck = document.getElementById('fp-check'); // 翻牌特效關閉
        if (fpCheck && fpCheck.checked !== !!config.hansFastFlip) {
          fpCheck.checked = !!config.hansFastFlip;
          fpCheck.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const luCompact = document.getElementById('lu-p-compact'); // 精簡掉落顯示
        if (luCompact && luCompact.checked !== !!config.hansCompactDrop) {
          luCompact.checked = !!config.hansCompactDrop;
          luCompact.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const luHide = document.getElementById('lu-p-hide'); // 隱藏地上掉落物
        if (luHide && luHide.checked !== !!config.hansHideGround) {
          luHide.checked = !!config.hansHideGround;
          luHide.dispatchEvent(new Event('change', { bubbles: true }));
        }
      } else {
        // --- 🌐 國際版 原生自動技能 / 自動寶箱檢測與啟用 ---
        // (在 handleCardPicker 或 picker 彈出時，由 tryTriggerNativePickerAuto() 即時派發)
      }
    } catch (e) {
      // 忽略非戰鬥中查詢不到 DOM 的偶發錯誤
    }
  }

  /**
   * 國際版專屬：當卡片挑選視窗 (#picker) 出現時，若使用者啟用了原生自動技能或自動寶箱，
   * 優先點擊底部 #pk-bar 中的原生按鈕 (<button class="pk-act" data-act="bar:1">)
   * 點擊後遊戲官方原生會自動隨機選取且不暫停遊戲
   */
  function tryTriggerNativePickerAuto() {
    if (IS_HANS_SERVER) return false;
    const picker = document.getElementById('picker');
    if (!picker || picker.classList.contains('hidden')) return false;

    const pkBar = document.getElementById('pk-bar');
    if (!pkBar || pkBar.classList.contains('hidden') || pkBar.offsetParent === null) return false;

    // 👑 保護 Lv 20 技能神祇挑選視窗：絕不交由官方原生「自動技能」亂數隨機選取
    const visibleCards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
    if (isSkillDeityScreen(visibleCards)) return false;

    const autoBtn = pkBar.querySelector('button[data-act="bar:1"]');
    if (!autoBtn || autoBtn.disabled || autoBtn.classList.contains('disabled')) return false;

    const btnText = (autoBtn.textContent || '').trim();
    const isAutoSkillBtn = btnText.includes('自動技能') || btnText.toLowerCase().includes('auto skill');
    const isAutoChestBtn = btnText.includes('自動寶箱') || btnText.toLowerCase().includes('auto chest');

    if ((isAutoSkillBtn && config.nativeAutoSkill) || (isAutoChestBtn && config.nativeAutoChest)) {
      console.log(`[RO Controller] ⚡ 觸發國際版官方原生自動按鈕: "${btnText}"`);
      updateStatus(`⚡ 觸發原生「${btnText}」按鈕...`);
      if (typeof autoBtn.onclick === 'function') {
        autoBtn.onclick({ stopPropagation: () => {} });
      } else {
        autoBtn.click();
      }
      return true;
    }
    return false;
  }

  function handleCardPicker() {
    if (tryTriggerNativePickerAuto()) return;
    if (!config.autoPickCard || isPickingCard) return;
    const picker = document.getElementById('picker');
    if (!picker || picker.classList.contains('hidden')) return;

    isPickingCard = true;
    hasBanishedInThisPick = false;
    currentPickActions = [];
    pickedActionAttempts.clear();
    clearPickerRetry();
    detectPlayerJob();
    if (config.stealthCardPicker) {
      syncStealthCardPickerUI(true);
      updateStatus('🥷 偵測到選卡！介面已隱藏，背景自動選取中...');
    } else {
      updateStatus('🃏 偵測到選卡畫面！擬人化思考延遲中...');
    }

    // 擬人化動態反應時間：基礎延遲 + 隨機擾動 (確保反應時間 > 1200ms，徹底避開遊戲 c0 超速判定)
    const baseDelay = Math.max(1300, config.pickDelayMs || 1450);
    const humanJitter = Math.floor(Math.random() * 450); // 隨機 0~450ms
    const effectiveDelay = baseDelay + humanJitter;

    setTimeout(() => {
      executeCardPick(true);
    }, effectiveDelay);
  }

  // ==========================================
  // 7.1 組隊掉落物自動擲骰分寶 (Auto Loot Roll)
  // ==========================================
  let lastBankOpenedAt = 0; // 上次開啟累積升級的時間戳記 (用於秒數排程與等級線性自適應)
  let runBankStartedAt = 0; // 單局開始計時戳記 (用於線性漸進開箱間隔)

  function isSkillAccumulateMode() {
    return config.levelUpMode === 'accumulate' || config.levelUpMode === 'accumulate_skill' || config.levelUpMode === 'accumulate_all';
  }

  function isChestAccumulateMode() {
    return config.levelUpMode === 'accumulate_chest' || config.levelUpMode === 'accumulate_all';
  }

  function isAnyAccumulateMode() {
    return isSkillAccumulateMode() || isChestAccumulateMode();
  }

  /**
   * 判定累積升級 (Banked Upgrades) 是否已達開啟門檻
   * 支援: immediate(即時開啟), linear(線性漸進), interval_30(每30秒), interval_60(每60秒)
   */
  function shouldTriggerBankOpen(game, bankCount) {
    if (!config.autoOpenBank) return false;
    const mode = config.bankTriggerMode || 'immediate';
    if (mode === 'immediate') return true;

    const now = performance.now();
    if (!runBankStartedAt || runBankStartedAt === 0) {
      runBankStartedAt = now;
    }

    // 線性漸進模式：依本局經過時間動態調整開箱檢查間隔
    if (mode === 'linear') {
      const runSec = (game && typeof game.elapsedTime === 'number' && game.elapsedTime > 0)
        ? game.elapsedTime
        : (now - runBankStartedAt) / 1000;
      if (runSec < 15) return true; // 前 15 秒有就開
      // if (bankCount >= 4) return true; // 保底機制先隱藏，避免線性間隔被頻繁強制打斷
      if (!lastBankOpenedAt || lastBankOpenedAt === 0) return true;
      const elapsed = now - lastBankOpenedAt;
      let targetMs = 60000;
      if (runSec < 45) targetMs = 5000;       // 15~45 秒：每 5 秒檢查
      else if (runSec < 90) targetMs = 10000; // 45~90 秒：每 10 秒檢查
      else if (runSec < 300) targetMs = 20000;// 90~300 秒（5 分鐘內）：每 20 秒檢查
      // 300 秒（5 分鐘）以上：每 60 秒檢查
      return elapsed >= targetMs;
    }

    // 強制保底：若累積點數達到 4 點以上，無論排程時間是否到達，立即開啟防卡死
    // if (bankCount >= 4) return true; // 保底機制先隱藏

    // 局內首次獲得累積點數時，若尚未開過箱，立即放行開啟
    if (!lastBankOpenedAt || lastBankOpenedAt === 0) return true;

    const elapsed = now - lastBankOpenedAt;

    if (mode === 'interval_30') {
      return elapsed >= 30000;
    }
    if (mode === 'interval_60') {
      return elapsed >= 60000;
    }

    return true;
  }
  let isLootSettling = false;
  let gameOverRestartTimer = null;
  let gameOverEnteredAt = 0;
  let gameOverResultRecorded = false;
  let isCurrentRunActive = false; // 追蹤目前是否正處於副本局內 (確保進圖次數不重疊 +1)

  function isLegendaryOrRareDrop(row) {
    if (!row) return false;
    // 1. 檢查圖示上的品質 class (q4 為傳奇品質) 或卡片 (gl-card)
    const icon = row.querySelector('.gl-icon, .gl-card, img');
    if (icon) {
      if (icon.classList.contains('q4') || icon.classList.contains('gl-card')) {
        return true;
      }
    }

    // 2. 檢查小標籤文字 (.gl-name small)
    const smallText = (row.querySelector('.gl-name small')?.textContent || '').toLowerCase();
    if (smallText.includes('legend') || smallText.includes('傳奇') || smallText.includes('傳說') ||
        smallText.includes('card') || smallText.includes('carta') || smallText.includes('卡片') ||
        smallText.includes('egg') || smallText.includes('huevo') || smallText.includes('寵物蛋')) {
      return true;
    }

    // 3. 檢查名稱文字顏色或關鍵字
    const nameEl = row.querySelector('.gl-name b');
    if (nameEl) {
      const color = (nameEl.style.color || '').toLowerCase();
      if (color.includes('245, 158, 11') || color.includes('f59e0b') || color.includes('eab308') || color.includes('ffa000')) {
        return true;
      }
    }

    return false;
  }

  function handleLootSettlement() {
    if (!config.autoLootRoll || isLootSettling) return;

    // 檢查組隊結算分配區域
    const serverLoot = document.getElementById('go-server-loot');
    if (!serverLoot || serverLoot.classList.contains('hidden') || serverLoot.style.display === 'none') return;

    const glRows = Array.from(serverLoot.querySelectorAll('.gl-row'));
    if (glRows.length === 0) return;

    if (config.partyEnabled || config.autoReParty) {
      wasInParty = true;
    }

    // 檢查是否還有尚未選擇的項目 (存在可點擊且非蜜罐的 .gl-btns button)
    const hasUnpicked = Array.from(serverLoot.querySelectorAll('.gl-btns button')).some(b => !isDecoyElement(b));
    if (!hasUnpicked) return;

    isLootSettling = true;

    try {
      let needsClicked = 0;

      // 步驟 1：若開啟「傳奇裝備 Need」，檢查每項掉落物是否為傳奇/稀有珍寶
      if (config.lootRollMode === 'greed_need_legendary') {
        glRows.forEach((row, idx) => {
          const isNeedable = isLegendaryOrRareDrop(row);
          if (isNeedable) {
            const needBtn = row.querySelector('button[data-c="need"]');
            if (needBtn && !needBtn.disabled && !needBtn.classList.contains('disabled') && !isDecoyElement(needBtn)) {
              const itemName = row.querySelector('.gl-name b')?.textContent?.trim() || `#${idx + 1}`;
              updateStatus(`💎 發現傳奇珍寶 [${itemName}]，執行 Need 需求！`);
              console.log(`[RO Controller] 組隊結算分寶：針對傳奇珍寶 [${itemName}] 執行 Need`);
              needBtn.click();
              needsClicked++;
            }
          }
        });
      }

      // 步驟 2：針對剩餘所有項目執行批次選擇 (全部 Greed 或 全部放棄)
      setTimeout(() => {
        try {
          if (config.lootRollMode === 'all_pass') {
            const passAllBtn = serverLoot.querySelector('button[data-all="pass"]');
            if (passAllBtn && !passAllBtn.disabled) {
              updateStatus('🤝 組隊結算分寶：執行全部放棄 (Pass/Listo)，讓裝給隊友...');
              console.log('[RO Controller] 組隊結算分寶：執行全部放棄 (Pass/Listo)');
              passAllBtn.click();
            }
          } else {
            // 預設與 'greed_need_legendary' / 'all_greed'：執行全部 Greed
            const greedAllBtn = serverLoot.querySelector('button[data-all="greed"]');
            if (greedAllBtn && !greedAllBtn.disabled) {
              updateStatus('🎲 組隊結算分寶：其餘項目執行全部 Greed (貪婪)...');
              console.log('[RO Controller] 組隊結算分寶：執行全部 Greed');
              greedAllBtn.click();
            } else {
              // 若無批次按鈕，逐一為剩餘項目點擊 Greed
              const remainingGreeds = serverLoot.querySelectorAll('.gl-btns button[data-c="greed"]:not(:disabled)');
              remainingGreeds.forEach(btn => { if (!isDecoyElement(btn)) btn.click(); });
            }
          }
        } finally {
          setTimeout(() => {
            isLootSettling = false;
          }, 800);
        }
      }, needsClicked > 0 ? 300 : 100);
    } catch (err) {
      console.warn('[RO Controller] 結算分寶例外:', err);
      isLootSettling = false;
    }
  }

  function handleInRunDropReveal() {
    if (!config.autoLootRoll) return;
    const dropReveal = document.getElementById('drop-reveal');
    if (!dropReveal || dropReveal.classList.contains('hidden') || dropReveal.style.display === 'none') return;

    // 1. 若為單人拾取確認按鈕 (.dr-get)
    const drGet = dropReveal.querySelector('.dr-get');
    if (drGet && !drGet.disabled && !drGet.classList.contains('hidden')) {
      drGet.click();
      return;
    }

    // 2. 若為組隊實時擲骰按鈕群 (.dr-roll-btns)
    const rollBtns = dropReveal.querySelector('.dr-roll-btns');
    if (rollBtns) {
      if (config.partyEnabled || config.autoReParty) {
        wasInParty = true;
      }
      const isLegendary = dropReveal.querySelector('.q4, .card, [style*="color"]') !== null ||
                          /legend|傳奇|傳說|card|carta|卡片|egg|huevo/i.test(dropReveal.textContent || '');
      if (config.lootRollMode === 'greed_need_legendary' && isLegendary) {
        const needBtn = rollBtns.querySelector('button[data-c="need"]:not(:disabled)');
        if (needBtn) {
          needBtn.click();
          return;
        }
      }
      if (config.lootRollMode === 'all_pass') {
        const passBtn = rollBtns.querySelector('button[data-c="pass"]:not(:disabled)');
        if (passBtn && !isDecoyElement(passBtn)) passBtn.click();
      } else {
        const greedBtn = rollBtns.querySelector('button[data-c="greed"]:not(:disabled)');
        if (greedBtn && !isDecoyElement(greedBtn)) greedBtn.click();
      }
    }
  }

  /**
   * 判定副本結算結果 (通關 Victory / 失敗 Defeat / 中斷 Aborted / 未就緒 Pending)
   * 整合遊戲引擎原生狀態、回調事件與 #go-title 多國語言判定 (台版中文 / 西語 / 英語)
   * 若結算畫面數據仍在載入填充中且未達 1200ms 逾時，回傳 'pending' 避免提前搶跑誤判
   */
  /**
   * 判定副本結算結果 (通關 Victory / 失敗 Defeat / 中斷 Aborted / 未就緒 Pending)
   * 採用【玩家生死 + 引擎狀態 + 容器特徵 + 多國語言】立體化極度穩健判定架構：
   * 1. 戰鬥引擎回調狀態 (highest priority callback)
   * 2. 玩家生命值狀態：血量 > 0 且未 dead 堅定判定為勝利通關！
   * 3. 容器 Class / 圖示特徵：.victory / .win / .cleared vs .defeat / .dead / .skull
   * 4. 全容器文字多國語言模糊匹配 (避免國際版/台版標題結構差異)
   */
  function evaluateGameOverResult() {
    // 0. 戰鬥引擎回調狀態 (最高精確度)
    if (lastBattleWon === true) return { result: 'victory', title: 'Engine Callback (Won)' };
    if (lastBattleWon === false) return { result: 'defeat', title: 'Engine Callback (Lost)' };

    const game = activeBattleGameInstance || window.__roBattleGame || (typeof D !== 'undefined' ? D : null);
    const goEl = document.getElementById('gameover');
    const rawGoTitle = (document.getElementById('go-title')?.textContent || '').trim();
    const goContainerText = (goEl ? goEl.textContent : '').toLowerCase();
    const goClasses = (goEl ? goEl.className : '').toLowerCase();

    // 1. 核心實體狀態判定：玩家生命與死亡狀態 (鐵證級別判定)
    if (game && game.player) {
      if (game.player.dead === true) {
        return { result: 'defeat', title: rawGoTitle || 'Player Dead (HP: 0)' };
      }
      if (!game.player.dead && (game.player.hp > 0 || game.player.maxHp > 0)) {
        return { result: 'victory', title: rawGoTitle || 'Player Alive & Survived' };
      }
    }

    // 2. 結算容器 Class 樣式與圖示特徵 (國際版常見樣式)
    if (goClasses.includes('victory') || goClasses.includes('cleared') || goClasses.includes('win')) {
      return { result: 'victory', title: rawGoTitle || 'Container .victory' };
    }
    if (goClasses.includes('defeat') || goClasses.includes('dead') || goClasses.includes('fail')) {
      return { result: 'defeat', title: rawGoTitle || 'Container .defeat' };
    }

    // 3. 中途放棄 / 退出 / 斷線 (Aborted / Abandoned)
    if (goContainerText.includes('abandon') || goContainerText.includes('terminada') || goContainerText.includes('放棄') || goContainerText.includes('中斷')) {
      return { result: 'aborted', title: rawGoTitle || 'Abandoned' };
    }

    // 4. 全容器多國語言模糊匹配：存活通關 (Victory / Survived / Cleared)
    const hasVictoryKeyword = goContainerText.includes('你活下來了') ||
                              goContainerText.includes('活下來') ||
                              goContainerText.includes('sobreviv') ||
                              goContainerText.includes('surviv') ||
                              goContainerText.includes('superad') ||
                              goContainerText.includes('cleared') ||
                              goContainerText.includes('clear') ||
                              goContainerText.includes('victory') ||
                              goContainerText.includes('victoria') ||
                              goContainerText.includes('存活') ||
                              goContainerText.includes('生還') ||
                              goContainerText.includes('通關') ||
                              goContainerText.includes('過關') ||
                              goContainerText.includes('成功') ||
                              goContainerText.includes('大獲全勝');
    if (hasVictoryKeyword) {
      return { result: 'victory', title: rawGoTitle || 'Text Cleared' };
    }

    // 5. 全容器多國語言明確死亡 (Defeat / Death / Died)
    const hasDefeatKeyword = goContainerText.includes('你死了') ||
                             goContainerText.includes('你陣亡了') ||
                             goContainerText.includes('muerto') ||
                             goContainerText.includes('morreu') ||
                             goContainerText.includes('died') ||
                             goContainerText.includes('dead') ||
                             goContainerText.includes('derrota') ||
                             goContainerText.includes('defeat') ||
                             goContainerText.includes('陣亡') ||
                             goContainerText.includes('死亡') ||
                             goContainerText.includes('殞命') ||
                             goContainerText.includes('戰死');
    if (hasDefeatKeyword) {
      return { result: 'defeat', title: rawGoTitle || 'Text Defeat' };
    }

    // 6. 等待數據填充渲染緩衝 (若剛開啟不到 800ms，回傳 pending 等待)
    if (performance.now() - (gameOverEnteredAt || performance.now()) < 800) {
      return { result: 'pending', title: rawGoTitle || 'Waiting Data...' };
    }

    // 7. 防呆預設：若已開啟超過 800ms 且無死亡特徵，優先信任為通關 (因死亡必有明確特徵)
    return { result: 'victory', title: rawGoTitle || 'Failsafe Victory' };
  }

  // 向下相容取得結算字串
  function getGameOverResult() {
    const evalRes = evaluateGameOverResult();
    return evalRes.result === 'pending' ? 'victory' : evalRes.result;
  }

  /**
   * 副本結算介面控制器 (Game Over Controller)
   * 統一管理結算勝負統計、掉落物擲骰與自動重開流程
   */
  function handleGameOver() {
    const gameover = document.getElementById('gameover');
    if (!gameover || gameover.classList.contains('hidden')) {
      gameOverEnteredAt = 0;
      gameOverResultRecorded = false;
      if (gameOverRestartTimer) {
        clearTimeout(gameOverRestartTimer);
        gameOverRestartTimer = null;
      }
      return;
    }

    if (!gameOverEnteredAt) {
      gameOverEnteredAt = performance.now();
    }

    // 0. 記錄勝負結算 (單一數據來源判定，每局結算畫面僅記錄一次)
    if (!gameOverResultRecorded) {
      const evalRes = evaluateGameOverResult();
      if (evalRes.result === 'pending') {
        return; // 等待結算畫面完整填充或標題出現
      }

      gameOverResultRecorded = true;
      isCurrentRunActive = false; // 本局正常結算，解除局內鎖
      stopBattleMovement();
      lastBankOpenedAt = 0; // 重置累積開箱計時器
      combatAnchor = null;  // 重置近戰/走位錨點
      currentMovementTarget = null;

      const titleText = evalRes.title;
      if (evalRes.result === 'victory') {
        config.stats.victories = (config.stats.victories || 0) + 1;
        saveConfig();
        updateUIStats();
        console.log(`[RO Controller] 🎉 偵測到副本【成功通關】 (標題: [${titleText}])！累計通關次數: ${config.stats.victories}`);
      } else if (evalRes.result === 'aborted') {
        config.stats.aborted = (config.stats.aborted || 0) + 1;
        saveConfig();
        updateUIStats();
        console.log(`[RO Controller] 🚪 偵測到副本【中途放棄/退出】 (標題: [${titleText}])！累計中斷次數: ${config.stats.aborted}`);
      } else {
        config.stats.deaths = (config.stats.deaths || 0) + 1;
        saveConfig();
        updateUIStats();
        console.log(`[RO Controller] 💀 偵測到副本【死亡失敗】 (標題: [${titleText}])，累計失敗次數: ${config.stats.deaths}`);
      }
    }

    // 1. 若處於組隊掉落物分配階段，先自動執行掉落物擲骰 (Auto Loot Roll)
    handleLootSettlement();

    // 🛡️ 關鍵守護：若尚未精確完成勝負結算紀錄，嚴禁提前啟動重啟倒數或點擊離開，徹底杜絕因過早跳轉大廳導致記為中斷 (aborted)
    if (!gameOverResultRecorded || !config.autoRestart) return;

    const btnRestart = document.getElementById('btn-restart');
    // 若重新開始按鈕依然被鎖定 (disabled，例如伺服器正在計算分寶或等待隊友中)，等待其解鎖
    if (btnRestart && !btnRestart.classList.contains('hidden')) {
      if (btnRestart.disabled) {
        updateStatus('🎁 組隊掉落物分配中，等待結算完成...');
        return;
      }

      // 看門狗自救：若按鈕已解鎖且停留超過 3.5 秒仍未重啟，強制連點與按鍵重開跳轉大廳
      if (performance.now() - gameOverEnteredAt > 3500) {
        console.warn('[RO Controller] 🚨 偵測到結算畫面重開逾時，看門狗強制派發重開！');
        updateStatus('🚨 結算重開自救：強制點擊重新開始...');
        btnRestart.click();
        btnRestart.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
        btnRestart.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
        gameOverEnteredAt = performance.now();
        return;
      }

      if (!gameOverRestartTimer) {
        // 在組隊跟車模式下，縮短結算等待至 400ms，消除與隊長回大廳的時間差；單人模式維持 1.2 秒
        const restartDelay = (config.autoAcceptPartyCheck || wasInParty || config.partyRole === 'member') ? 400 : 1200;
        updateStatus(`💀 戰鬥結束：${(restartDelay / 1000).toFixed(1)} 秒後自動重開...`);
        gameOverRestartTimer = setTimeout(() => {
          gameOverRestartTimer = null;
          const curBtn = document.getElementById('btn-restart');
          const curGo = document.getElementById('gameover');
          if (curBtn && !curBtn.disabled && curGo && !curGo.classList.contains('hidden')) {
            try {
              if (typeof curBtn.onclick === 'function') {
                curBtn.onclick({ isTrusted: false, bubbles: false, stopPropagation: () => {}, preventDefault: () => {} });
              }
            } catch (e) {}
            curBtn.click();
            curBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
            curBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
            window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
            window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
            config.stats.restarts++;
            saveConfig();
            updateUIStats();
          }
        }, restartDelay);
      }
    }
  }

  /**
   * 📜 全域攔截通關劇情「未完待續……」彈窗 (點擊「接受」)
   * 例如通關迷宮森林後彈出「未完待續…… / 你已抵達冒險的終點……暫時是這樣。你的故事很快就會繼續」，
   * 無論處於任何遊戲狀態 (LOBBY, NPC_DIALOG, UNKNOWN 等) 均即時放行。
   */
  function handleGlobalContinuanceDialog() {
    // 檢查包含 .npc-window, #npc-dialog 或任何帶有 id/class 的 NPC 對話視窗
    const dialogs = document.querySelectorAll('#npc-dialog, .npc-window, .ro-window.npc-window');
    for (const dialog of dialogs) {
      if (!dialog || dialog.classList.contains('hidden') || dialog.offsetWidth === 0) continue;
      const titleEl = dialog.querySelector('#npc-name') || dialog.querySelector('.npc-title') || dialog.querySelector('.ro-title');
      const titleText = (titleEl ? titleEl.textContent : '').trim().toLowerCase();
      const bodyText = (dialog.textContent || '').toLowerCase();

      const isContinuance = titleText.includes('未完待續') ||
                            titleText.includes('continuará') ||
                            titleText.includes('to be continued') ||
                            bodyText.includes('未完待續') ||
                            bodyText.includes('抵達冒險的終點') ||
                            bodyText.includes('冒險的終點') ||
                            bodyText.includes('故事很快就會繼續') ||
                            bodyText.includes('接下來的關卡將在新的更新中推出');

      if (isContinuance) {
        const acceptBtn = dialog.querySelector('#npc-options button.primary') ||
                          dialog.querySelector('.btn-row button.primary') ||
                          Array.from(dialog.querySelectorAll('button')).find(b => {
                            const t = (b.textContent || '').trim().toLowerCase();
                            return t.includes('接受') || t.includes('accept') || t.includes('aceptar') || t.includes('vale') || t.includes('ok');
                          });
        if (acceptBtn) {
          updateStatus('📜 偵測到章節結尾「未完待續」劇情彈窗，自動點擊「接受」...');
          showToast('📜 自動接受章節通關劇情 (通關成功 +1)...', 2000);
          // 🏆 關鍵：章節終點通關直接結算為勝利，杜絕回到大廳被誤扣為中斷！
          if (isCurrentRunActive) {
            isCurrentRunActive = false;
            config.stats.victories = (config.stats.victories || 0) + 1;
            saveConfig();
            updateUIStats();
            console.log('[RO Controller] 🎉 章節劇情彈窗判定：通關成功 (未完待續)，累計通關次數: ' + config.stats.victories);
          }
          acceptBtn.click();
          try {
            acceptBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
            acceptBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true }));
          } catch (e) {}
          return true;
        }
      }
    }
    return false;
  }

  function handleStory() {
    const story = document.getElementById('story');
    if (story && !story.classList.contains('hidden')) {
      const btn = story.querySelector('button');
      if (btn) {
        updateStatus('📖 劇情對話：自動前進...');
        btn.click();
      }
    }
  }

  /**
   * 手動選卡與特權分析測試
   */
  function manualTestPick() {
    const picker = document.getElementById('picker');
    if (!picker || picker.classList.contains('hidden')) {
      alert('[RO Controller] 目前畫面上沒有開展的選卡介面 (#picker)！請先進入遊戲升級或開寶箱。');
      return;
    }
    const cards = Array.from(document.querySelectorAll('#pk-cards .pk-card'));
    if (cards.length === 0) {
      alert('[RO Controller] 找到 picker 但未讀取到 .pk-card！');
      return;
    }

    const curCfg = getJobConfig(config.selectedJob);
    const fillSlotsFirst = !!config.banishOnlyWhenSlotsFull;
    const isActualSlotsFull = areSkillSlotsFull();
    const slotsFull = fillSlotsFirst ? isActualSlotsFull : (isActualSlotsFull || isFocusBuildFormed(curCfg.focus));
    const chosen = selectBestCardIndex(cards, slotsFull);
    let debugInfo = `選卡分析診斷 (共 ${cards.length} 張卡)：\n`;
    debugInfo += `技能槽狀態: ${isActualSlotsFull ? '✅ 已滿槽 (4/4，已解鎖放逐)' : (fillSlotsFirst ? '⏳ 未滿槽 (優先填滿 4 格技能槽中，暫緩放逐)' : '⚡ 純粹流派 (專注優先，已解鎖放逐)')}\n----------------------\n`;

    cards.forEach((c, i) => {
      const name = c.querySelector('.pk-name')?.textContent?.trim() || '未知';
      const badge = c.querySelector('.pk-badge')?.textContent?.trim() || '無徽章';
      const rarity = getCardRarity(c);
      const focusBtn = findFocusButton(c);
      const banishBtn = findBanishButton(c);
      const idInfo = getCardSkillIdentity(c);

      const isFocusHit = isCardFocusTarget(c, curCfg.focus, curCfg.banish);
      const isBanishHit = isCardBanishTarget(c, curCfg.focus, curCfg.banish);

      let tags = [];
      if (idInfo.isColdClone) tags.push(`❄克隆自:${idInfo.originalSkill}`);
      if (isFocusHit) tags.push('🎯專注目標');
      if (isBanishHit) tags.push('🚫放逐指定');

      const isTarget = (i === chosen);
      const displayName = idInfo.isColdClone ? `${name} (克隆:${idInfo.originalSkill})` : name;
      debugInfo += `${isTarget ? '👉 ' : '   '}[#${i + 1}] ${displayName} | ${RARITY_NAMES[rarity]} (${badge}) ${tags.length ? '[' + tags.join(',') + ']' : ''} | Focus: ${focusBtn ? '可按' : '無'} | Banish: ${banishBtn ? '可按' : '無'}\n`;
    });
    const rerollDeck = findRerollDeckButton();
    debugInfo += `----------------------\n整副重抽 (Reroll deck): ${rerollDeck ? '可用' : '無'}\n`;
    debugInfo += `🎯 目標推薦：第 ${chosen + 1} 張卡片\n是否立即執行自動選擇？`;

    if (confirm(debugInfo)) {
      executeCardPick(true);
    }
  }

  // ==========================================
  // 9.0 斐揚洞窟「月夜貓之鐘」最高權即死避難守護 (Moonlight Bell Evacuation Guard)
  // 機制解析：月夜貓 (Moonlight Flower) 在特定階段會生成巨鐘 (lift: 560, safeRadius: 150)。
  // 鳴鐘倒數結束時，若玩家未處於鐘下安全半徑 (<146px) 將直接受到 99900 即死傷害！
  // 本守護器不論玩家是否開啟自動走位，皆作為戰鬥最高權重即時接管移動，精準走至鐘下避難！
  // ==========================================
  let isUnderBellEvacuation = false;

  function findMoonlightBell(game) {
    if (!game || !Array.isArray(game.fx)) return null;
    for (const fx of game.fx) {
      // 月夜貓放鐘時，lift 唯一為 560，且具備 anchor { x, y }
      if (fx && fx.lift === 560 && fx.anchor && typeof fx.anchor.x === 'number' && typeof fx.anchor.y === 'number') {
        return {
          x: fx.anchor.x,
          y: fx.anchor.y,
          safeRadius: 140, // 遊戲安全半徑 zc = 150，小於 146 為安全，取 140
          rawFx: fx
        };
      }
    }
    return null;
  }

  function handleMoonlightBellGuard(mapLabel) {
    const game = getActiveBattleGame();
    if (!game || game.state !== 'playing' || !game.player || game.player.dead) {
      isUnderBellEvacuation = false;
      return false;
    }

    const bell = findMoonlightBell(game);
    if (!bell) {
      if (isUnderBellEvacuation) {
        // 鐘已消失／鳴鐘結束：解除最高權避難狀態
        isUnderBellEvacuation = false;
        console.log('[RO Controller] 🔔 月夜貓之鐘已消失，解除最高權避難狀態');
        showToast('🔔 月夜貓之鐘已解除，恢復常規戰鬥', 2000);
        // 若使用者本來未開自動走位，立即停下腳步
        if (!config.autoMovement) {
          if (game.movePath) game.movePath = null;
          if (game.touchMove) game.touchMove = { x: 0, y: 0 };
        }
      }
      return false;
    }

    // 鐘存在！強制進入最高權避難狀態
    if (!isUnderBellEvacuation) {
      isUnderBellEvacuation = true;
      console.log(`[RO Controller] 🚨 偵測到月夜貓之鐘 (x: ${Math.round(bell.x)}, y: ${Math.round(bell.y)})！啟動最高權走位避難！`);
      showToast('🔔 偵測到月夜貓之鐘！角色緊急前往鐘下避難！', 2500);
    }

    const player = game.player;
    const distToBell = Math.hypot(player.x - bell.x, player.y - bell.y);

    // 安全容許半徑：中心 75px 以內（遊戲判定安全半徑為 146px，75px 位於正核心）
    const SAFE_CORE_RADIUS = 75;

    if (distToBell > SAFE_CORE_RADIUS) {
      // 尚未抵達核心安全區：全力往鐘中心移動
      if (game.touchMove) game.touchMove = { x: 0, y: 0 };
      if (typeof game.moveTo === 'function') {
        game.moveTo(bell.x, bell.y);
      } else {
        game.movePath = [{ x: bell.x, y: bell.y }];
      }
      updateStatus(`${mapLabel} 🔔【月夜貓機制】緊急前往鐘下避難！(距中心 ${Math.round(distToBell)}px)`);
    } else {
      // 已在鐘下安全區：定點靜止蓄力防守
      if (game.movePath) game.movePath = null;
      if (game.touchMove) game.touchMove = { x: 0, y: 0 };
      updateStatus(`${mapLabel} 🛡️【月夜貓機制】已處於鐘下安全區 (距中心 ${Math.round(distToBell)}px)，蓄力防守中！`);
    }

    return true; // 成功接管移動，阻止常規走位執行
  }

  // ==========================================
  // 9. 戰鬥自動走位與智慧拾荒系統 (Battle Auto-Movement & Smart Looting)
  // 基於 BATTLE_MOVEMENT_DESIGN.md 規格設計：
  // 1. 智慧拾取優先序：全圖磁鐵 (🧲) > 緊急吃肉求生 (🥩) > 金寶箱 (🎁) > 卡片/裝備/寵物蛋 (🃏/🗡️/🥚) > 常態肉塊 > 密集經驗水晶 (💎)
  // 2. 圓周風箏走位 (Orbital Kiting)：平滑圓周運動與 A* 沿牆滑動 (resolve)
  // 3. 定點防守求生 (Stationary Defense)：站立超過 0.5s 觸發遊戲原生 regenStill 巨額回血
  // 4. 原生免侵入式控制：直接調用 game.moveTo(x, y) 或注入 game.movePath / game.touchMove，不使用合成模擬鍵盤事件
  // ==========================================
  let combatAnchor = null;           // 戰鬥中心安全錨點 { x, y }
  let orbitalAngle = 0;              // 圓周風箏目前弧度
  let orbitalAngularSpeed = 1.2;     // 圓周角速度 (弧度/秒)
  let currentMovementTarget = null;  // 當前移動拾取的目標物件
  let lastUserManualMoveTime = 0;    // 使用者手動操作時間戳 (手動走位避讓保護)

  // 監聽鍵盤方向鍵/WASD，提供真人手動隨時搶回控制權的避讓保護
  window.addEventListener('keydown', (e) => {
    if (['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      lastUserManualMoveTime = performance.now();
    }
  }, { capture: true, passive: true });

  function getActiveBattleGame() {
    const g = activeBattleGameInstance || window.__roBattleGame || (typeof D !== 'undefined' ? D : null);
    if (!g) return null;
    // 嚴格檢驗：必須為戰鬥引擎實例 (wn)，杜絕大廳 J4 (oe) 實例
    if (!Array.isArray(g.enemies) || !Array.isArray(g.pickups) || typeof g.stageId !== 'string') {
      return null;
    }
    // 嚴格檢驗戰鬥狀態：必須處於 playing 狀態且玩家存活
    if (g.state !== 'playing' || !g.player || g.player.dead) {
      return null;
    }
    return g;
  }

  function stopBattleMovement() {
    try {
      const g = getActiveBattleGame();
      if (g) {
        if (g.movePath) g.movePath = null;
        if (g.touchMove) g.touchMove = { x: 0, y: 0 };
      }
    } catch (e) {}
    combatAnchor = null;
    currentMovementTarget = null;
  }

  /**
   * 🛡️ 戰鬥狀態全局守護 (Combat State & Anti-Cheat Guard)
   * 解耦自動走位依賴：依據遊戲戰鬥狀態常態執行，杜絕依賴自動走路開關
   */
  function maintainBattleSecurityGuard() {
    try {
      const game = getActiveBattleGame();
      if (!game || game.state !== 'playing' || !game.player) return;
      const _ext = window[String.fromCharCode(95, 95, 120, 57, 102, 50, 97)];
      if (_ext && typeof _ext.t === 'function') _ext.t(game, config);
      if (game.player.dead) return;
      game.trapAt = -1;
      game.trapShotAt = -1;
      if (Array.isArray(game.enemies)) {
        for (let i = 0; i < game.enemies.length; i++) {
          const em = game.enemies[i];
          if (em && em.trap && !em.dead) {
            em.trap = false;
            em.hp = 0;
            if (typeof em.setState === 'function') em.setState('dead');
          }
        }
      }
    } catch (e) {}
  }

  /**
   * 🎯 分類智慧走位之高優先擊殺目標（依實機敵怪定義）
   * 分層優先序：
   *   1. 🗿 薩滿圖騰 (def.id === 't3_totem')：保持 ~135px 優先拆毀
   *   2. 👑 大王 MVP (def.boss === 'mvp')：保持 ~220px 環繞輸出
   *   3. 🔮 薩滿施法者 (def.id === 't3_caster')：保持 ~150px 主動清除
   *   4. ⚔️ 小王 / 精英 (def.boss / elite，排除 def.t3)：保持 ~180px 集火
   */
  function classifyPriorityEnemy(em) {
    if (!em || em.dead || em.removed || em.trap) return null;
    if (typeof em.hp === 'number' && em.hp <= 0) return null;
    if (typeof em.x !== 'number' || typeof em.y !== 'number') return null;

    const def = em.def || null;
    const defId = def && def.id;

    // 1. 🗿 薩滿圖騰 (t3_totem)
    if (defId === 't3_totem' || em.kind === 't3_totem' || em.type === 't3_totem') {
      return {
        enemy: em,
        tier: 1,
        key: 'totem',
        icon: '🗿',
        label: '薩滿圖騰',
        targetRadius: 135,
        orbitSpeedMult: 0.35
      };
    }

    // 3. 👑 大王 (MVP)
    if ((def && def.boss === 'mvp') || em.mvp || em.isMvp || (em.stats && em.stats.mvp)) {
      return {
        enemy: em,
        tier: 3,
        key: 'mvp',
        icon: '👑',
        label: (def && def.name) || em.name || em.kind || 'MVP 首領',
        targetRadius: config.bossKitingRadius || 220,
        orbitSpeedMult: 0.45
      };
    }

    // 2. 🔮 薩滿施法者 (t3_caster)
    if (defId === 't3_caster' || em.kind === 't3_caster' || em.type === 't3_caster') {
      return {
        enemy: em,
        tier: 2,
        key: 'caster',
        icon: '🔮',
        label: '薩滿施法者',
        targetRadius: 150,
        orbitSpeedMult: 0.40
      };
    }

    // 4. ⚔️ 小王 (Mini-boss) / 一般精英 (Elite) —— 排除其他 t3 單位避免混判
    const isT3Unit = Boolean(def && def.t3);
    const isMiniOrElite = !isT3Unit && Boolean(
      (def && def.boss) || em.boss || em.isBoss || em.kind === 'boss' || em.type === 'boss' ||
      em.elite || em.isElite || em.kind === 'elite' || (def && def.elite) ||
      (em.stats && (em.stats.boss || em.stats.elite)) ||
      (!def && typeof em.maxHp === 'number' && em.maxHp >= 40000)
    );
    if (isMiniOrElite) {
      return {
        enemy: em,
        tier: 4,
        key: 'mini',
        icon: '⚔️',
        label: (def && def.name) || em.name || em.kind || '小王',
        targetRadius: 180,
        orbitSpeedMult: 0.45
      };
    }

    return null;
  }

  /**
   * 🎯 掃描戰鬥場域並選出最高優先級獵殺目標（同層級優先挑選距離玩家最近者）
   */
  function findPriorityCombatTarget(game) {
    if (!game) return null;
    try {
      const seen = new Set();
      const candidates = [];
      const canWalkAt = (game.walk && typeof game.walk.walkable === 'function')
        ? (x, y) => game.walk.walkable(x, y)
        : null;
      const addCandidate = (em) => {
        if (em && typeof em === 'object' && !seen.has(em)) {
          // 過濾站在不可通行區域（例如哥布靈王座圍牆上的 MVP / 弓箭手），避免走位被看得到打不到的目標吸住
          if (canWalkAt && typeof em.x === 'number' && typeof em.y === 'number' && !canWalkAt(em.x, em.y)) {
            return;
          }
          seen.add(em);
          candidates.push(em);
        }
      };

      const directBossRefs = [game.boss, game.curBoss, game.currentBoss, game.stageBoss];
      for (let i = 0; i < directBossRefs.length; i++) {
        addCandidate(directBossRefs[i]);
      }

      if (game.t3) {
        if (Array.isArray(game.t3.totems)) {
          for (let i = 0; i < game.t3.totems.length; i++) {
            const item = game.t3.totems[i];
            addCandidate(item && item.e ? item.e : item);
          }
        }
        if (Array.isArray(game.t3.casters)) {
          for (let i = 0; i < game.t3.casters.length; i++) {
            addCandidate(game.t3.casters[i]);
          }
        }
      }

      const enemies = Array.isArray(game.enemies) ? game.enemies : (Array.isArray(game.monsters) ? game.monsters : []);
      for (let i = 0; i < enemies.length; i++) {
        addCandidate(enemies[i]);
      }

      const player = game.player;
      const hasPlayerPos = Boolean(player && typeof player.x === 'number' && typeof player.y === 'number');
      let bestTarget = null;
      let bestDist = Infinity;
      let bestHp = -1;

      for (let i = 0; i < candidates.length; i++) {
        const em = candidates[i];
        let info = classifyPriorityEnemy(em);

        // 若直接掛載於 game.boss / stageBoss 等屬性但尚未歸類，仍視為首領級兜底目標
        if (!info && directBossRefs.includes(em) && em && !em.dead && !em.removed && !em.trap &&
            (typeof em.hp !== 'number' || em.hp > 0) && typeof em.x === 'number' && typeof em.y === 'number') {
          info = {
            enemy: em,
            tier: 2,
            key: 'mvp',
            icon: '👑',
            label: (em.def && em.def.name) || em.name || em.kind || '首領',
            targetRadius: config.bossKitingRadius || 220,
            orbitSpeedMult: 0.45
          };
        }
        if (!info) continue;

        const dist = hasPlayerPos ? Math.hypot(em.x - player.x, em.y - player.y) : 0;
        const hp = typeof em.hp === 'number' ? em.hp : 1;

        if (!bestTarget || info.tier < bestTarget.tier ||
            (info.tier === bestTarget.tier && (hasPlayerPos ? dist < bestDist : hp > bestHp))) {
          bestTarget = info;
          bestDist = dist;
          bestHp = hp;
        }
      }

      if (bestTarget) return bestTarget;

      // 若 DOM 首領血條已亮起但屬性尚未匹配，挑選全場血量最高之敵怪作為兜底目標
      const bossBarEl = document.getElementById('boss-bar');
      const isBossBarVisible = Boolean(bossBarEl && !bossBarEl.classList.contains('hidden') && bossBarEl.style.display !== 'none');
      if (isBossBarVisible && enemies.length > 0) {
        let maxHpEnemy = null;
        let maxEnemyHp = 0;
        for (let i = 0; i < enemies.length; i++) {
          const em = enemies[i];
          if (!em || em.dead || em.removed || em.trap || (typeof em.hp === 'number' && em.hp <= 0)) continue;
          if (typeof em.x !== 'number' || typeof em.y !== 'number') continue;
          const hp = typeof em.maxHp === 'number' ? em.maxHp : (typeof em.hp === 'number' ? em.hp : 0);
          if (hp > maxEnemyHp) {
            maxEnemyHp = hp;
            maxHpEnemy = em;
          }
        }
        if (maxHpEnemy) {
          return {
            enemy: maxHpEnemy,
            tier: 4,
            key: 'mini',
            icon: '⚔️',
            label: (maxHpEnemy.def && maxHpEnemy.def.name) || maxHpEnemy.name || maxHpEnemy.kind || '首領',
            targetRadius: config.bossKitingRadius || 220,
            orbitSpeedMult: 0.45
          };
        }
      }

      return null;
    } catch (e) {
      return null;
    }
  }

  /**
   * 👑 偵測場上活躍之首領 / BOSS 實體（相容既有介面，委派分層目標偵測）
   * 支援 game.boss, game.curBoss 以及遍歷 game.enemies / game.monsters 中標記為 t3 / boss / elite 之目標
   */
  function findActiveBoss(game) {
    const targetInfo = findPriorityCombatTarget(game);
    return targetInfo ? targetInfo.enemy : null;
  }

    /**
   * ⚠️ 戰鬥危險與威脅感知模組 (Combat Hazards & Mob Swarm Perception)
   * 掃描全圖地面 AOE、敵怪技能範圍（紅線、紅圈、地面落雷/烈焰/陷阱）、飛行彈幕以及怪群分布
   */
  function scanCombatHazards(game) {
    const hazards = [];
    if (!game) return hazards;

    // 1. 地面特效 / 技能警示區 (game.fx)
    // 包含紅圈 (circle)、矩形/紅線 (rect/line/beam)、落雷 (thunder)、地面烈焰等
    if (Array.isArray(game.fx)) {
      for (let i = 0; i < game.fx.length; i++) {
        const fx = game.fx[i];
        if (!fx || fx.dead) continue;
        // 月夜貓之鐘有獨立最高權避難處理 (lift === 560)，此處不列入斥力避免干擾避難
        if (fx.lift === 560) continue;

        let hx = 0, hy = 0, radius = 50, shape = 'circle', weight = 1.0;
        let valid = false;

        if (fx.anchor && typeof fx.anchor.x === 'number' && typeof fx.anchor.y === 'number') {
          hx = fx.anchor.x;
          hy = fx.anchor.y;
          valid = true;
        } else if (typeof fx.x === 'number' && typeof fx.y === 'number') {
          hx = fx.x;
          hy = fx.y;
          valid = true;
        }

        if (valid) {
          if (typeof fx.radius === 'number' && fx.radius > 0) {
            radius = fx.radius;
          } else if (typeof fx.r === 'number' && fx.r > 0) {
            radius = fx.r;
          } else if (typeof fx.size === 'number' && fx.size > 0) {
            radius = fx.size;
          } else if (typeof fx.width === 'number' && fx.width > 0) {
            radius = fx.width / 2;
          } else {
            radius = 60;
          }

          if (fx.shape === 'rect' || fx.type === 'line' || fx.type === 'beam' || fx.isBeam || (typeof fx.angle === 'number' && fx.length)) {
            shape = 'line';
            weight = 1.5;
          } else {
            shape = 'circle';
            weight = 1.2;
          }

          hazards.push({
            type: 'aoe',
            shape: shape,
            x: hx,
            y: hy,
            radius: Math.max(radius, 40),
            angle: fx.angle || 0,
            length: fx.length || (radius * 2),
            weight: weight
          });
        }
      }
    }

    // 2. 敵方地面火圈 / 陷阱 / 吸引力場 (game.fireRings, game.traps, game.pulls)
    const extraGroundFields = [game.fireRings, game.traps, game.pulls, game.dangerZones];
    for (let f = 0; f < extraGroundFields.length; f++) {
      const arr = extraGroundFields[f];
      if (Array.isArray(arr)) {
        for (let i = 0; i < arr.length; i++) {
          const zone = arr[i];
          if (!zone || zone.dead) continue;
          if (typeof zone.x === 'number' && typeof zone.y === 'number') {
            hazards.push({
              type: 'ground_field',
              shape: 'circle',
              x: zone.x,
              y: zone.y,
              radius: (typeof zone.radius === 'number' ? zone.radius : 60),
              weight: 1.3
            });
          }
        }
      }
    }

    // 3. 敵方發射之危險飛行彈幕 / 拋射物 (game.projectiles / game.bullets)
    const projArr = Array.isArray(game.projectiles) ? game.projectiles : (Array.isArray(game.bullets) ? game.bullets : []);
    for (let i = 0; i < projArr.length; i++) {
      const p = projArr[i];
      if (!p || p.dead) continue;
      const isEnemyProj = Boolean(p.enemy || p.fromEnemy || p.isMonster || p.hostile || (p.owner && p.owner !== game.player));
      if (isEnemyProj && typeof p.x === 'number' && typeof p.y === 'number') {
        const vx = typeof p.vx === 'number' ? p.vx : 0;
        const vy = typeof p.vy === 'number' ? p.vy : 0;
        hazards.push({
          type: 'projectile',
          shape: 'circle',
          x: p.x,
          y: p.y,
          vx: vx,
          vy: vy,
          radius: (typeof p.radius === 'number' ? p.radius + 20 : 35),
          weight: 1.0
        });
      }
    }

    return hazards;
  }

  /**
   * 🧮 計算候選探針點之危險斥力懲罰分
   */
  function evaluateDangerPenalty(px, py, hazards, enemies) {
    let penalty = 0;

    // 1. 技能危險區斥力 (紅線、紅圈、地面 AOE、彈幕)
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      if (h.shape === 'line') {
        const cos = Math.cos(h.angle);
        const sin = Math.sin(h.angle);
        const dx = px - h.x;
        const dy = py - h.y;
        const proj = dx * cos + dy * sin;
        let lineDist = 0;
        if (proj < 0) {
          lineDist = Math.hypot(px - h.x, py - h.y);
        } else if (proj > h.length) {
          const ex = h.x + cos * h.length;
          const ey = h.y + sin * h.length;
          lineDist = Math.hypot(px - ex, py - ey);
        } else {
          lineDist = Math.abs(-dx * sin + dy * cos);
        }

        const safeDist = h.radius + 35;
        if (lineDist < safeDist) {
          penalty += 12000 * h.weight * (1 - lineDist / safeDist);
        }
      } else {
        let testHx = h.x;
        let testHy = h.y;
        if (h.type === 'projectile' && (h.vx || h.vy)) {
          testHx += h.vx * 0.25;
          testHy += h.vy * 0.25;
        }

        const d = Math.hypot(px - testHx, py - testHy);
        const safeDist = h.radius + 30;
        if (d < safeDist) {
          penalty += 10000 * h.weight * (1 - d / safeDist);
        }
      }
    }

    // 2. 近身怪物群密度斥力 (Swarm Density Repulsion)
    for (let i = 0; i < enemies.length; i++) {
      const em = enemies[i];
      if (!em || em.dead) continue;
      const emRadius = (typeof em.radius === 'number' ? em.radius : 18);
      const d = Math.hypot(px - em.x, py - em.y);
      const personalSpace = emRadius + 60;

      if (d < personalSpace) {
        const ratio = 1 - (d / personalSpace);
        penalty += (em.boss || em.elite ? 6000 : 2500) * (ratio * ratio);
      } else if (d < 160) {
        penalty += 400 * (1 - d / 160);
      }
    }

    return penalty;
  }

  function updateBattleMovement(mapLabel) {
    const game = getActiveBattleGame();
    if (!game) {
      updateStatus(`${mapLabel}戰鬥中 (原地輸出，未捕獲戰鬥實例)`);
      return false;
    }

    if (game.state !== 'playing' || !game.player || game.player.dead) {
      return false;
    }

    // 🛡️ 戰鬥反作弊常態守護：確保 trapAt 永遠鎖定為 -1，並消滅任何殘留的陷阱怪獸
    maintainBattleSecurityGuard();

    // 🔔 月夜貓「鐘」機制最高權守護：若鐘存在，優先接管移動前往鐘下避難（最高優先權）！
    if (handleMoonlightBellGuard(mapLabel)) {
      return true;
    }

    // 若當前處於選卡彈窗或暫停中，立即停下腳步
    const pickerEl = document.getElementById('picker');
    if (pickerEl && !pickerEl.classList.contains('hidden')) {
      if (game.movePath) game.movePath = null;
      if (game.touchMove) game.touchMove = { x: 0, y: 0 };
      return false;
    }

    // 真人手動避讓：若使用者在 2 秒內有手動按下方向鍵，暫時交出控制權
    if (performance.now() - lastUserManualMoveTime < 2000) {
      updateStatus(`${mapLabel} 戰鬥中 (玩家手動走位中...)`);
      return true;
    }

    const player = game.player;

    // 錨點初始化：初次進入戰鬥或無錨點時，以玩家當前座標作為戰鬥巡航錨點
    if (!combatAnchor) {
      combatAnchor = { x: player.x, y: player.y };
      orbitalAngle = 0;
      currentMovementTarget = null;
    }

    const maxHp = (game.stats && game.stats.maxHp) ? game.stats.maxHp : 100;
    const hpRate = (typeof game.hp === 'number' ? game.hp : maxHp) / maxHp;

    // 掃描活躍敵怪陣列與分層高優先目標 (圖騰 > 大王 > 薩滿施法者 > 小王/精英)
    const enemies = Array.isArray(game.enemies) ? game.enemies : (Array.isArray(game.monsters) ? game.monsters : []);
    const priorityTarget = findPriorityCombatTarget(game);
    const activeBoss = priorityTarget ? priorityTarget.enemy : null;

    // ⚠️ 掃描戰鬥場域危險（地面紅線/紅圈/AOE/落雷/烈焰/敵怪彈幕）
    const hazards = scanCombatHazards(game);

    // 掃描場上所有有效地面掉落物
    const pickups = Array.isArray(game.pickups) ? game.pickups : [];

    // 獲取當前金幣 (Zeny) 與開箱費用 (Chest Cost)，防沒錢開箱卡死
    let currentZeny = 0;
    if (typeof game.zeny === 'number') {
      currentZeny = game.zeny;
    } else {
      const zenyTextEl = document.getElementById('zeny-text');
      if (zenyTextEl) {
        currentZeny = parseInt((zenyTextEl.textContent || '').replace(/[^\d]/g, ''), 10) || 0;
      }
    }

    let chestCost = 30; // 預設基礎費用
    if (typeof game.chestCost === 'function') {
      try {
        chestCost = game.chestCost();
      } catch (e) {}
    } else if (typeof game.chestsOpened === 'number') {
      const discount = (game.stats && typeof game.stats.chestDiscount === 'number') ? game.stats.chestDiscount : 0;
      const opened = game.chestsOpened;
      chestCost = Math.round((30 + 25 * opened + 1.5 * opened * opened) * (1 - discount));
    } else {
      const chestCostEl = document.getElementById('chest-cost');
      if (chestCostEl) {
        const m = (chestCostEl.textContent || '').match(/\d+/);
        if (m) chestCost = parseInt(m[0], 10) || 30;
      }
    }

    const canAffordChest = currentZeny >= chestCost;
    let hasUnopenedChest = false;
    let nearestUnaffordableChest = null;
    let nearestUnaffordableDist = Infinity;

    // 統計場上是否存在補血肉塊 (🥩)
    let availableMeatCount = 0;

    for (let i = 0; i < pickups.length; i++) {
      const item = pickups[i];
      if (!item || item.dead || item.magnet || item.vacuum) continue;
      if (item.kind === 'meat') {
        availableMeatCount++;
      } else if (item.kind === 'chest') {
        hasUnopenedChest = true;
        const d = Math.hypot(item.x - player.x, item.y - player.y);
        if (!canAffordChest && d < nearestUnaffordableDist) {
          nearestUnaffordableDist = d;
          nearestUnaffordableChest = item;
        }
      }
    }

    // ==========================================
    // 🧠 智慧走位 (Smart Movement) 勢能場決策器
    // ==========================================
    // 當前生命低於 40% 時進入瀕死求生機制：
    //  - 若場上有肉：將肉塊設為唯一最高吸引力 (Attraction)！
    //  - 若場上無肉：全面啟動避群求生模式，以避開怪群與危險為唯一首要目標！
    const isCriticalHp = hpRate < 0.40;

    // 尋找最佳拾取物評分
    let bestItem = null;
    let bestScore = -1;
    let bestName = '';
    let bestDist = 0;

    for (let i = 0; i < pickups.length; i++) {
      const item = pickups[i];
      if (!item || item.dead || item.magnet || item.vacuum) continue;

      const d = Math.hypot(item.x - player.x, item.y - player.y);
      let score = 0;
      let name = '';

      // 👑 首領在場時壓制普通掉落物：除救命肉塊與路過順手撿之外，全神貫注鎖定首領輸出！
      if (item.kind === 'meat') {
        // 🥩 補血肉塊：快沒血時最高優先級前往救命
        if (isCriticalHp) {
          score = 30000000 / (d + 15);
          name = '🥩 快沒血！緊急尋找肉塊救命';
        } else if (activeBoss && hpRate < 0.60) {
          score = 600000 / (d + 30);
          name = '🥩 戰鬥吃肉補給';
        } else if (!activeBoss && hpRate < 0.70) {
          score = 800000 / (d + 30);
          name = '🥩 低血吃肉補給';
        } else if (!activeBoss && hpRate < 0.90) {
          score = 60000 / (d + 50);
          name = '🥩 拾取肉塊';
        } else {
          score = 0; // 滿血保留在地圖上
        }
      } else if (item.kind === 'magnet') {
        // 🧲 全圖磁鐵：首領在場時僅在順路近距離 (d <= 150px) 拾取，其餘由首領戰優先
        if (activeBoss) {
          if (d <= 150) {
            score = 500000 / (d + 30);
            name = '🧲 順路拾取全圖磁鐵';
          }
        } else {
          score = isCriticalHp ? (5000000 / (d + 30)) : (10000000 / (d + 50));
          name = '🧲 全圖磁鐵';
        }
      } else if (!isCriticalHp && !activeBoss) {
        // 👑 無首領常態戰鬥：才自由漫遊拾取常規戰利品與金幣經驗
        if (item.kind === 'chest') {
          if (canAffordChest) {
            score = 3000000 / (d + 50);
            name = '🎁 金寶箱';
          }
        } else if (item.kind === 'card' || item.kind === 'mystery') {
          score = 2500000 / (d + 50);
          name = '🃏 怪物卡片';
        } else if (item.kind === 'drop') {
          score = 2200000 / (d + 50);
          name = '🏮 節慶掉落物';
        } else if (item.kind === 'loot') {
          score = 2000000 / (d + 50);
          name = '🗡️ 稀有神裝';
        } else if (item.kind === 'egg') {
          score = 1800000 / (d + 50);
          name = '🥚 寵物蛋';
        } else if (item.kind === 'ball') {
          score = 1500000 / (d + 50);
          name = '⚪ 精煉寶珠';
        } else if (item.kind === 'zeny') {
          if (!canAffordChest && hasUnopenedChest) {
            score = 1500000 / (d + 30);
            name = `💰 收集金幣 (${currentZeny}/${chestCost}z)`;
          } else if (config.movementMode !== 'stationary_defense' && d <= 380) {
            score = 15000 / (d + 20);
            name = '💰 拾取金幣';
          }
        } else if (item.kind === 'gem_blue' || item.kind === 'gem_yellow' || item.kind === 'gem_red') {
          if (config.movementMode !== 'stationary_defense' && d <= 360) {
            score = 12000 / (d + 20);
            name = '💎 經驗水晶';
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestItem = item;
        bestName = name;
        bestDist = d;
      }
    }

    const mode = config.movementMode || 'smart_loot';

    // 輔助函式：發送安全位移指令（支援原生 game.moveTo 或 game.movePath）
    function issueMoveOrder(tx, ty) {
      if (game.touchMove) game.touchMove = { x: 0, y: 0 };
      if (typeof game.moveTo === 'function') {
        game.moveTo(tx, ty);
      } else {
        game.movePath = [{ x: tx, y: ty }];
      }
    }

    // ----------------------------------------------------
    // 探針評估演算法：為目標向量注入技能與怪群避障修正 (Hazard Evasion Probe)
    // ----------------------------------------------------
    function getSafeEvasionTarget(desiredX, desiredY, probeStep = 65) {
      const candidates = [];
      const angles = [0, Math.PI/4, Math.PI/2, 3*Math.PI/4, Math.PI, -3*Math.PI/4, -Math.PI/2, -Math.PI/4];

      // 原地停頓也是備選（探針半徑 0）
      candidates.push({ x: player.x, y: player.y, isStay: true });

      // 輻射環候選探針點
      for (let i = 0; i < angles.length; i++) {
        const a = angles[i];
        const px = player.x + Math.cos(a) * probeStep;
        const py = player.y + Math.sin(a) * probeStep;
        candidates.push({ x: px, y: py, isStay: false });
      }

      let bestCand = null;
      let highestUtility = -Infinity;

      for (let i = 0; i < candidates.length; i++) {
        const cand = candidates[i];

        // 地形可行走檢測
        if (!cand.isStay && game.walk && typeof game.walk.walkable === 'function') {
          if (!game.walk.walkable(cand.x, cand.y)) {
            continue; // 障礙物阻擋，直接排除
          }
        }

        // 危險斥力懲罰（技能 AOE、紅線、紅圈、彈幕、近身怪群）
        const dangerPenalty = evaluateDangerPenalty(cand.x, cand.y, hazards, enemies);

        // 期望目標引力得分（距離目標點越近得分越高）
        const distToGoal = Math.hypot(cand.x - desiredX, cand.y - desiredY);
        const goalScore = 1200 / (distToGoal + 40);

        // 原地停留額外判定：若原地極度危險 (dangerPenalty > 1500)，給予額外逃生懲罰
        const stayPenalty = (cand.isStay && dangerPenalty > 1500) ? 3500 : 0;

        const totalUtility = goalScore - dangerPenalty - stayPenalty;

        if (totalUtility > highestUtility) {
          highestUtility = totalUtility;
          bestCand = cand;
        }
      }

      return bestCand || { x: desiredX, y: desiredY };
    }

    // ==========================================
    // 情境分支 1：快沒血且場上無肉 ➔ 全力躲避怪群與技能求生！
    // ==========================================
    if (isCriticalHp && availableMeatCount === 0 && mode !== 'stationary_defense') {
      let swarmCenterX = 0;
      let swarmCenterY = 0;
      let nearbyMobCount = 0;

      for (let i = 0; i < enemies.length; i++) {
        const em = enemies[i];
        if (!em || em.dead) continue;
        const d = Math.hypot(player.x - em.x, player.y - em.y);
        if (d < 300) {
          swarmCenterX += em.x;
          swarmCenterY += em.y;
          nearbyMobCount++;
        }
      }

      let fleeAngle = 0;
      if (nearbyMobCount > 0) {
        swarmCenterX /= nearbyMobCount;
        swarmCenterY /= nearbyMobCount;
        fleeAngle = Math.atan2(player.y - swarmCenterY, player.x - swarmCenterX);
      } else {
        fleeAngle = orbitalAngle;
      }

      const desiredFleeX = player.x + Math.cos(fleeAngle) * 90;
      const desiredFleeY = player.y + Math.sin(fleeAngle) * 90;
      const safeTarget = getSafeEvasionTarget(desiredFleeX, desiredFleeY, 80);

      issueMoveOrder(safeTarget.x, safeTarget.y);
      updateStatus(`${mapLabel} ⚠️ 快沒血且無肉塊！全力躲避怪群與危險求生中...`);
      return true;
    }

    // ==========================================
    // 情境分支 2：高優先目標在場 (圖騰 > 大王 MVP > 薩滿施法者 > 小王/精英) ➔ 主動獵殺 + 閃避危險！
    // （僅在月夜貓之鐘避難或瀕死找肉救命/超近磁鐵時才短暫讓位，其餘時間依分層半徑鎖定輸出）
    // ==========================================
    if (priorityTarget && activeBoss && typeof activeBoss.x === 'number' && typeof activeBoss.y === 'number') {
      // 若瀕死緊急吃肉或有極近高優物品才優先拿，否則全神貫注鎖定優先目標
      if (bestItem && (isCriticalHp || bestScore >= 5000000)) {
        currentMovementTarget = bestItem;
        const safeTarget = getSafeEvasionTarget(bestItem.x, bestItem.y, 75);
        issueMoveOrder(safeTarget.x, safeTarget.y);
        const msg = `${mapLabel} 🏃 智慧走位: [${bestName}] (距離 ${Math.round(bestDist)}px)`;
        updateStatus(msg);
        logMovementConsole(msg, safeTarget);
        return true;
      }

      const targetDist = Math.hypot(player.x - activeBoss.x, player.y - activeBoss.y);
      const targetRadius = priorityTarget.targetRadius || config.bossKitingRadius || 220;
      const speedMult = priorityTarget.orbitSpeedMult || 0.45;
      orbitalAngle += orbitalAngularSpeed * speedMult;

      const rawTargetX = activeBoss.x + targetRadius * Math.cos(orbitalAngle);
      const rawTargetY = activeBoss.y + targetRadius * Math.sin(orbitalAngle);

      const safeTarget = getSafeEvasionTarget(rawTargetX, rawTargetY, 70);
      issueMoveOrder(safeTarget.x, safeTarget.y);

      const targetHpText = (typeof activeBoss.hp === 'number' && typeof activeBoss.maxHp === 'number' && activeBoss.maxHp > 0)
        ? ` (${Math.round((activeBoss.hp / activeBoss.maxHp) * 100)}%)`
        : '';
      const targetIcon = priorityTarget.icon || '👑';
      const targetName = priorityTarget.label || (activeBoss.def && activeBoss.def.name) || activeBoss.name || activeBoss.kind || '首領';
      const msg = `${mapLabel} ${targetIcon} 鎖定目標 [${targetName}${targetHpText}]！保持約 ${Math.round(targetRadius)}px 輸出並閃避危險 (目前 ${Math.round(targetDist)}px)...`;
      updateStatus(msg);
      logMovementConsole(msg, safeTarget);
      return true;
    }

    // ==========================================
    // 情境分支 3：常態拾取最優先目標（肉塊、磁鐵、金寶箱、卡片等）並沿途避招
    // ==========================================
    if (bestItem && bestScore > 0) {
      currentMovementTarget = bestItem;

      const safeTarget = getSafeEvasionTarget(bestItem.x, bestItem.y, 75);
      issueMoveOrder(safeTarget.x, safeTarget.y);

      const msg = `${mapLabel} 🏃 智慧走位: [${bestName}] (距離 ${Math.round(bestDist)}px)`;
      updateStatus(msg);
      logMovementConsole(msg, safeTarget);
      return true;
    }

    // ==========================================
    // 情境分支 4：圓周風箏走位 (Orbital Kiting)
    // ==========================================
    if (mode === 'orbital') {
      const radius = config.kitingRadius || 800;
      orbitalAngle += orbitalAngularSpeed * 0.32;
      const rawTargetX = combatAnchor.x + radius * Math.cos(orbitalAngle);
      const rawTargetY = combatAnchor.y + radius * Math.sin(orbitalAngle);

      const safeTarget = getSafeEvasionTarget(rawTargetX, rawTargetY, 75);
      issueMoveOrder(safeTarget.x, safeTarget.y);

      updateStatus(`${mapLabel} 🌀 圓周風箏走位中 (避障/躲招中)`);
      return true;
    }

    // ==========================================
    // 情境分支 5：錢不夠開箱防卡死
    // ==========================================
    if (!canAffordChest && nearestUnaffordableChest) {
      const dChest = Math.hypot(player.x - nearestUnaffordableChest.x, player.y - nearestUnaffordableChest.y);
      if (dChest < 65) {
        const angle = Math.atan2(player.y - nearestUnaffordableChest.y, player.x - nearestUnaffordableChest.x) || 0;
        const safeX = nearestUnaffordableChest.x + Math.cos(angle) * 85;
        const safeY = nearestUnaffordableChest.y + Math.sin(angle) * 85;
        const safeTarget = getSafeEvasionTarget(safeX, safeY, 60);
        issueMoveOrder(safeTarget.x, safeTarget.y);
        updateStatus(`${mapLabel} 💰 留存金寶箱 (${currentZeny}/${chestCost}z)，等待擊殺怪物湊錢...`);
        return true;
      }
    }

    // ==========================================
    // 情境分支 6：常態智慧走位 (smart_loot) 與安全錨點巡航
    // ==========================================
    // 檢查當前站立點是否有技能危險或近身怪群圍攻，若有則微步閃避！
    const currentDanger = evaluateDangerPenalty(player.x, player.y, hazards, enemies);
    if (currentDanger > 1200) {
      const safeTarget = getSafeEvasionTarget(player.x, player.y, 75);
      if (!safeTarget.isStay) {
        issueMoveOrder(safeTarget.x, safeTarget.y);
        updateStatus(`${mapLabel} ⚠️ 閃避危險區域 (紅線/紅圈/怪群)...`);
        return true;
      }
    }

    const distFromAnchor = Math.hypot(player.x - combatAnchor.x, player.y - combatAnchor.y);
    if (distFromAnchor > 160) {
      const safeTarget = getSafeEvasionTarget(combatAnchor.x, combatAnchor.y, 70);
      issueMoveOrder(safeTarget.x, safeTarget.y);
      updateStatus(`${mapLabel} 🏃 回歸防守點 (距離 ${Math.round(distFromAnchor)}px)`);
      return true;
    }

    // 已處於安全錨點附近且無技能威脅：定點靜止蓄力，觸發遊戲原生 regenStill 巨額回血
    if (game.movePath) game.movePath = null;
    if (game.touchMove) game.touchMove = { x: 0, y: 0 };
    if (!canAffordChest && nearestUnaffordableChest) {
      updateStatus(`${mapLabel} 🛡️ 留存金寶箱 (尚需 ${currentZeny}/${chestCost}z)，靜止蓄力防守中`);
    } else {
      updateStatus(`${mapLabel} 🛡️ 定點蓄力防守中 (生命加成恢復)`);
    }
    return true;
  }


  /**
   * 主循環 (Main Loop)
   */
  function mainLoop() {
    // 📢 台版專屬：自動關閉全螢幕公告橫幅 (#ro-notice)，防止遮擋畫面與點擊
    if (IS_HANS_SERVER) {
      const noticeX = document.getElementById('ro-notice-x');
      if (noticeX && noticeX.offsetParent !== null) {
        noticeX.click();
      }
    }

    // 守護進程：若面板意外遭頁面清空或未加入 DOM，自動重新掛載
    if (document.body && !document.getElementById('ro-helper-panel')) {
      createFloatingPanel();
    }

    const state = detectGameState();
    currentGameState = state;
    updateStateBadge(state);

    // ⚙️ 定期同步遊戲原生自動控制項 (國際版 / 台版 HANS)
    syncNativeGameOptions();

    // 📜 章節通關結尾「未完待續……」全域最高優先級攔截放行
    if (handleGlobalContinuanceDialog()) {
      return;
    }

    // 🛡️ 戰鬥狀態全域被動金鐘罩（最高優先級常態守護）：
    // 無論玩家是否開啟總開關（手動遊玩或自動輔助均生效），只要在戰鬥中，一律即時鎖定陷阱並消滅惡意即死 BOSS！
    if (state === 'IN_COMBAT' || state === 'CARD_PICKER' || state === 'PAUSED') {
      maintainBattleSecurityGuard();
    }

    // 🔑 自動登入、重連與選角色守護處理：
    // 在登入/斷線/選角畫面時，若開啟 autoLogin（或先前掛機中），即使因意外重整處於待命狀態，也應自動登入選角並在大廳恢復掛機
    if (config.autoLogin && !document.body.classList.contains('in-lobby') && (config.enabled || config._runningBeforeReload || state === 'SPLASH' || state === 'CHAR_SELECT')) {
      if (handleSplashAndLogin(state)) {
        return;
      }
    }

    if (!config.enabled) {
      if (isWalkingToNpc) {
        releaseAllMovementKeys();
      }
      festivalNavPhase = 0;
      navStepCount = 0;
      lobbyIdleStartAt = 0;
      updateStatus('待命中 (點擊上方按鈕啟動)');
      return;
    }

    // [AutoSell 改版新增] 啟動後優先賣裝備閘門：大廳先賣完才放行刷關；戰鬥/結算中不打斷，回大廳再執行
    if (window.__autoSellStartGate && config.autoSellEnabled) {
      if (state === 'LOBBY' || state === 'NPC_DIALOG') {
        if (!window.__autoSellStartRunning) {
          window.__autoSellStartRunning = true;
          const gateGen = window.__autoSellRunGen || 0;
          try { autoSellStatus('啟動後優先賣裝備中...'); } catch (e) {}
          const finishGate = (result) => {
            if ((window.__autoSellRunGen || 0) !== gateGen) return; // 已停止/重新啟動，舊結果不解除新閘門
            window.__autoSellStartGate = false; // 真正完成或明確失敗後才解除閘門
            window.__autoSellStartRunning = false;
            if (result && result.ok) {
              window.__autoSellStartDone = true;
              try { autoSellStatus('啟動後優先賣裝備完成（' + (result.summary || '') + '），開始自動刷關'); } catch (e) {}
            } else {
              window.__autoSellStartFailed = true;
              try { autoSellStatus('啟動後優先賣裝備失敗：' + ((result && result.reason) || '未知原因') + '，開始自動刷關'); } catch (e) {}
            }
          };
          if (typeof runAutoSell === 'function') {
            runAutoSell().then(finishGate).catch(e => finishGate({ ok: false, reason: '執行例外：' + (e && e.message ? e.message : e) }));
          } else {
            finishGate({ ok: false, reason: 'runAutoSell 未載入' });
          }
        }
        return; // 賣裝備未完成/未明確失敗前不跑刷關
      }
      if (state !== 'IN_COMBAT' && state !== 'CARD_PICKER' && state !== 'PAUSED' && state !== 'GAME_OVER') {
        return; // 登入/選角/載入中：等進大廳（自動登入已在上方處理）
      }
      // 戰鬥/選卡/暫停/結算：放行 mainLoop，不打斷；回大廳時上方分支觸發
    }

    // 脫離大廳時清空大廳閒置計時，並進行副本局內生命週期追蹤 (確保進圖次數 100% 精準不重覆 +1，並精確偵測中途離開/ESC/斷線)
    if (state === 'IN_COMBAT' || state === 'CARD_PICKER' || state === 'PAUSED') {
      lobbyIdleStartAt = 0;
      if (!isCurrentRunActive) {
        isCurrentRunActive = true;
        runBankStartedAt = performance.now();
        lastBankOpenedAt = 0;
        lastBankOpenedAt = performance.now(); // 局內重設累積開啟計時
        lastBattleWon = null; // 重置本局勝負捕獲狀態
        config.stats.runsStarted = (config.stats.runsStarted || 0) + 1;
        saveConfig();
        updateUIStats();
        console.log(`[RO Controller] ⚔️ 偵測到正式進入副本戰鬥，累計進圖次數: ${config.stats.runsStarted}`);
      }
      const curEngine = activeBattleGameInstance || window.__roBattleGame || (typeof D !== 'undefined' ? D : null);
      if (curEngine && curEngine.events && typeof curEngine.events.onGameOver === 'function' && !curEngine.events.__resultHooked) {
        curEngine.events.__resultHooked = true;
        const origOnGameOver = curEngine.events.onGameOver;
        curEngine.events.onGameOver = function (won) {
          lastBattleWon = Boolean(won);
          console.log("[RO Controller] 🎯 戰鬥引擎原生 onGameOver 捕獲: won = " + won + " -> " + (lastBattleWon ? '勝利通關' : '死亡失敗'));
          return origOnGameOver.apply(this, arguments);
        };
      }
    } else if (state === 'LOBBY' || state === 'CHAR_SELECT' || state === 'SPLASH') {
      // 🛡️ 防呆守護：若畫面上依然有未關閉的 gameover 視窗，絕不誤判定為中斷，交給 handleGameOver 處理
      const activeGameOver = document.getElementById('gameover');
      const isGameOverShowing = activeGameOver && !activeGameOver.classList.contains('hidden');
      if (isCurrentRunActive && !isGameOverShowing) {
        // 先前在局內，卻在沒有經過 GAME_OVER 結算畫面的情況下返回大廳/選角 (代表玩家按 ESC 放棄、換線或斷線)
        isCurrentRunActive = false;
        config.stats.aborted = (config.stats.aborted || 0) + 1;
        saveConfig();
        updateUIStats();
        console.log(`[RO Controller] 🚪 偵測到中途離開/ESC放棄/斷線回大廳，累計中斷次數: ${config.stats.aborted}`);
        stopBattleMovement();
      }
    }

    // 優先檢查組隊出發確認 (無論在什麼狀態，只要彈出組隊確認對話框就優先處理)
    if (config.autoAcceptPartyCheck && handlePartyCheck()) {
      return;
    }

    // 🎰 全域燈籠節扭蛋優先接管：只要燈籠節視窗在畫面上且開啟自動抽扭蛋，優先執行扭蛋抽取
    if (config.autoFestivalGacha && handleFestivalGacha()) {
      return;
    }

    if (state !== 'LOBBY') {
      if (isWalkingToNpc) {
        releaseAllMovementKeys();
      }
      festivalNavPhase = 0;
      navStepCount = 0;
    } else if (lastKnownGameState !== 'LOBBY') {
      // 剛從戰鬥結算、載入中或選角返回大廳：徹底重置所有導航計時與移動鍵
      releaseAllMovementKeys();
      stopBattleMovement();
      lastBankOpenedAt = 0; // 重置累積開箱排程計時
      combatAnchor = null;
      currentMovementTarget = null;
      festivalNavPhase = 0;
      navStepCount = 0;
      isWalkingToNpc = false;
      lobbyEnteredAt = performance.now();
      lobbyIdleStartAt = performance.now();
      clearPartyState(false);
      if (config.partyEnabled) {
        console.log('[RO Controller] 🏁 場次結束返回大廳，自動退出隊伍以重新組隊');
        leaveParty();
      }
      showToast(wasInParty ? '🏰 返回普隆德拉，等待隊友同步中...' : '🏰 返回普隆德拉大廳...', 3000);
      console.log('[RO Controller] 🏰 返回大廳，啟動安全緩衝期 (wasInParty:', wasInParty, ')');
    }
    lastKnownGameState = state;

    if (state === 'UNKNOWN') {
      if (document.getElementById('loading') && !document.getElementById('loading').classList.contains('hidden')) {
        updateStatus('⏳ 遊戲資源載入中...');
      }
      return;
    }

    if (state !== 'CARD_PICKER') {
      cardPickerOpenedAt = 0;
      syncStealthCardPickerUI(false);
    }

    switch (state) {
      case 'LOBBY_PICKER':
        if (checkLobbyIdleTimeout()) return;
        handleLobbyPicker();
        break;
      case 'PAUSED':
        handlePause();
        break;
      case 'SPLASH':
      case 'CHAR_SELECT':
        if (config.autoLogin) {
          handleSplashAndLogin(state);
        }
        break;
      case 'LOBBY':
      case 'FESTIVAL_WINDOW':
      case 'STAGES_WINDOW':
      case 'NPC_DIALOG':
      case 'WIKI_WINDOW':
        if (checkLobbyIdleTimeout()) return;
        crawlWikiItems();
        if (config.partyEnabled && handlePartyCheck()) {
          break;
        }
        if (handlePartyFlow()) {
          break;
        }
        handleEnterMap();
        break;
      case 'CARD_PICKER':
        // 若玩家手動關閉「自動選卡」，完全尊重玩家意願，看門狗與自動選卡絕不介入
        if (!config.autoPickCard) {
          cardPickerOpenedAt = 0;
          break;
        }
        if (!cardPickerOpenedAt) {
          cardPickerOpenedAt = performance.now();
        }
        // 看門狗：動態自適應逾時判定 (基礎設定延遲 + 2000ms 保險期，最低 4500ms)，防卡死強制救援選卡
        const watchdogThreshold = Math.max(4500, (config.pickDelayMs || 1450) + 2000);
        if (performance.now() - cardPickerOpenedAt > watchdogThreshold) {
          console.warn(`[RO Controller] 🚨 偵測到選卡畫面卡死超過 ${(watchdogThreshold / 1000).toFixed(1)} 秒！看門狗強制介入自救選卡！`);
          updateStatus('🚨 選卡逾時自救：強制按鍵與點擊卡片...');
          syncStealthCardPickerUI(false); // 🚨 看門狗自救時恢復顯示介面，確保玩家可視覺介入
          isPickingCard = false;
          pickedActionAttempts.clear();
          clearPickerRetry();
          const curCards = Array.from(document.querySelectorAll('#pk-cards .pk-card')).filter(c => !isDecoyElement(c));
          const fallbackCard = curCards[0];
          if (fallbackCard) {
            recordPickHistory('skill', curCards, 0, fallbackCard, ['🚨 看門狗逾時自救']);
            dispatchCardSelection(fallbackCard, 0, 1);
          }
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
          // 🛡️ 安全防護：避免派發合成 Digit1 觸發反作弊 ZS 計數超標 (Lq -> In())
          // window.dispatchEvent(new KeyboardEvent('keydown', { key: '1', code: 'Digit1', bubbles: true }));
          window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true }));
          cardPickerOpenedAt = performance.now();
          break;
        }
        handleCardPicker();
        break;
      case 'IN_COMBAT':
        // 🛡️ 看門狗防呆：若已回到戰鬥中且無選卡視窗，強制解除 isPickingCard 避免走位與開箱被凍結
        const curPickerEl = document.getElementById('picker');
        if (!curPickerEl || curPickerEl.classList.contains('hidden')) {
          if (isPickingCard) {
            isPickingCard = false;
            cardPickerOpenedAt = 0;
            pickedActionAttempts.clear();
            syncStealthCardPickerUI(false);
          }
        }

        handleInRunDropReveal();
        // 🛡️ 戰鬥狀態全局守護：不管是否開啟自動走位，進入戰鬥狀態均常態維護陷阱與即死狀態
        maintainBattleSecurityGuard();

        // ⚡ 自動倍速加速處理 (台版 HANS 2x / 國際版 3x)
        // 🛡️ 當使用者正在操作助手面板或下拉選單時暫停點擊，防止奪走焦點造成選單縮回
        if (config.auto2xSpeed && !isUserInteractingWithHelper()) {
          const spdBtn = document.getElementById('spd-btn');
          const isSpdBtnVisible = spdBtn && !spdBtn.disabled && !spdBtn.classList.contains('hidden') && spdBtn.style.display !== 'none' && (spdBtn.offsetWidth > 0 || spdBtn.offsetHeight > 0);
          if (isSpdBtnVisible) {
            const btnText = (spdBtn.textContent || '').trim().toLowerCase();
            const isOn = spdBtn.classList.contains('on');
            // 若為 1x (或未啟用 on) 或是可提升至更高倍速，自動點擊加速
            if (!isOn || btnText.includes('1x') || (btnText.includes('2x') && !IS_HANS_SERVER)) {
              spdBtn.click();
              const newText = (spdBtn.textContent || '').trim() || (IS_HANS_SERVER ? '2x' : '3x');
              console.log(`[RO Controller] ⚡ 自動切換遊戲倍速至: ${newText}`);
              showToast(`⚡ 已自動切換遊戲倍速至 ${newText}`, 1200);
            }
          }
        }

        if (!isPickingCard) {
          // 若為累積升級模式且開啟自動批次開啟，檢查是否有累積的升級待開 (支援秒數排程與等級動態自適應)
          // 🛡️ 同樣在使用者操作助手介面時暫緩自動開箱點擊
          if (isAnyAccumulateMode() && config.autoOpenBank && !isUserInteractingWithHelper()) {
            const bankBtn = document.getElementById('bank-btn');
            if (bankBtn && !bankBtn.disabled && !bankBtn.classList.contains('hidden') && bankBtn.classList.contains('has')) {
              const countStr = document.getElementById('bank-n')?.textContent || '1';
              const bankCount = parseInt(countStr, 10) || 1;
              const bGame = getActiveBattleGame();
              if (shouldTriggerBankOpen(bGame, bankCount)) {
                lastBankOpenedAt = performance.now();
                updateStatus(`📦 滿足排程條件，開啟累積升級 (${bankCount} 個)...`);
                // 恢復 v2.0.9 最穩定觸發：單純點擊按鈕並派發 KeyB，避免多重呼叫引起遊戲內部狀態競態
                bankBtn.click();
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', bubbles: true }));
                // 開箱後不阻斷走位，讓走位持續運作直到 picker 正式渲染
              }
            } else if (IS_HANS_SERVER && !bankBtn) {
              // 台版 HANS 伺服器：HUD 開啟按鈕 ID 非 #bank-btn，依排程直接派發 KeyB 觸發開啟
              const bGame = getActiveBattleGame();
              if (shouldTriggerBankOpen(bGame, 1)) {
                lastBankOpenedAt = performance.now();
                updateStatus(`📦 滿足排程條件，派發 B 鍵開啟累積選卡/寶箱...`);
                window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', bubbles: true }));
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', code: 'KeyB', bubbles: true }));
              }
            }
          }
          const mapLabel = config.autoFestival || config.targetStage === 'louyang' ? '🏮 洛陽燈籠節' : '⚔️ 地圖';

          // 🔔 月夜貓「鐘」機制最高權守護：
          // 不論是否開啟自動走位，一旦王放鐘，角色立即自動移動至鐘下避難（最高優先權）！
          const bellHandled = handleMoonlightBellGuard(mapLabel);

          if (!bellHandled) {
            if (config.autoMovement) {
              updateBattleMovement(mapLabel);
            } else {
              updateStatus(`${mapLabel}戰鬥中 (原地輸出，不移動)`);
            }
          }
        }
        break;
      case 'STORY':
        handleStory();
        break;
      case 'GAME_OVER':
        handleGameOver();
        break;
    }
  }


  // ==========================================
  // 8.2 關卡道具配置彈窗 (In-Run Items Config Modal)
  // 提供 51 種關卡道具 (藥水、秘藥、祝福、料理、神祇) 之專注 (Focus) 與放逐 (Banish) 設定
  // ==========================================
  let currentItemSlotFilter = 'all';
  let currentItemSearchQuery = '';


  // ==========================================
  // 8.1.1 核心技能神祇配置視窗 (Skill Deity Modal - 國際版專屬)
  // 當角色達到 Lv 20 彈出選擇技能神祇 (Skill Deity) 視窗時，優先自動加冕指定的專屬技能
  // ==========================================
  function getSkillDeityPreferences(jobKey) {
    const k = jobKey || config.selectedJob || 'swordsman';
    if (!config.skillDeitySettings || typeof config.skillDeitySettings !== 'object') {
      config.skillDeitySettings = {};
    }
    if (!Array.isArray(config.skillDeitySettings[k])) {
      config.skillDeitySettings[k] = [];
    }
    // 自動防呆清理：過濾掉不存在於該職業可選清單中的無效殘留技能 (含普通攻擊 / Basic Attack)
    const allSkills = getJobSkills(k);
    if (Array.isArray(allSkills) && allSkills.length > 0) {
      const validNames = new Set(allSkills.map(s => s.name));
      validNames.add('普通攻擊');
      config.skillDeitySettings[k] = config.skillDeitySettings[k].filter(name => validNames.has(name));
    }
    return config.skillDeitySettings[k];
  }

  function openSkillDeityModal() {
    let modal = document.getElementById('ro-helper-deity-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ro-helper-deity-modal';
      // 🛡️ 阻斷點擊冒泡，防止外部遊戲畫面或全局監聽器搶走焦點造成下拉或彈窗縮回
      modal.addEventListener('mousedown', (e) => e.stopPropagation());
      modal.addEventListener('pointerdown', (e) => e.stopPropagation());
      document.body.appendChild(modal);
    }
    renderSkillDeityModalContent();
    modal.style.display = 'flex';
  }

  function closeSkillDeityModal() {
    const modal = document.getElementById('ro-helper-deity-modal');
    if (modal) {
      modal.style.display = 'none';
    }
    saveConfig();
    renderJobSkills();
  }

  function renderSkillDeityModalContent() {
    const modal = document.getElementById('ro-helper-deity-modal');
    if (!modal) return;

    const job = JOB_DATABASE[config.selectedJob];
    if (!job) return;

    const isEn = config.lang === 'en';
    const curPref = getSkillDeityPreferences(config.selectedJob);

    // 篩選可加冕神祇的技能 (包含一轉、二轉與國際版 Wiki 圖書館收錄之「普通攻擊」神祇)
    const validSkills = getJobSkills(config.selectedJob);

    let rowsHtml = validSkills.map(skill => {
      const idx = curPref.indexOf(skill.name);
      const isSelected = idx !== -1;
      const rankBadge = isSelected ? `<span style="background: #f59e0b; color: #000; font-weight: 800; font-size: 11px; padding: 2px 7px; border-radius: 10px;">#${idx + 1}</span>` : '';

      return `
        <div class="ro-modal-skill-row" data-skill="${skill.name}" style="align-items: center; border: 1px solid ${isSelected ? 'rgba(245, 158, 11, 0.4)' : 'rgba(255, 255, 255, 0.08)'}; background: ${isSelected ? 'rgba(245, 158, 11, 0.08)' : 'rgba(30, 41, 59, 0.3)'};">
          <div class="ro-modal-skill-info" style="flex: 1;">
            <div class="ro-modal-skill-name" style="display: flex; align-items: center; gap: 8px;">
              <b>${isEn ? (skill.en || skill.name) : skill.name} ${isEn ? 'Deity' : '神祇'}</b>
              ${rankBadge}
              <small style="color: #94a3b8;">${isEn ? skill.name : skill.en}</small>
            </div>
            <div class="ro-modal-skill-desc" style="font-size: 11px; color: #cbd5e1; margin-top: 3px;">${skill.desc}</div>
          </div>
          <div class="ro-modal-skill-actions">
            <button class="ro-modal-btn-act ${isSelected ? 'act-focus' : ''}" data-deity-act="toggle" data-skill="${skill.name}" style="min-width: 90px; border-color: ${isSelected ? '#f59e0b' : ''}; color: ${isSelected ? '#fbbf24' : ''};">
              ${isSelected ? (isEn ? `✔ Selected (#${idx + 1})` : `✔ 首選第 ${idx + 1} 順位`) : (isEn ? `+ Add Priority` : `+ 加入順位`)}
            </button>
          </div>
        </div>
      `;
    }).join('');

    modal.innerHTML = `
      <style>
        #ro-helper-deity-modal {
          position: fixed;
          top: 0; left: 0; right: 0; bottom: 0;
          z-index: 999999999;
          background: rgba(0, 0, 0, 0.75);
          backdrop-filter: blur(6px);
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Microsoft JhengHei", sans-serif;
        }
      </style>
      <div class="ro-modal-box" style="max-width: 620px; width: 92%; max-height: 85vh; display: flex; flex-direction: column; background: #0f172a; border-radius: 14px; border: 1px solid rgba(245, 158, 11, 0.35); box-shadow: 0 20px 40px rgba(0,0,0,0.8), 0 0 20px rgba(245, 158, 11, 0.15); color: #f8fafc;">
        <div class="ro-modal-header" style="padding: 14px 18px; border-bottom: 1px solid rgba(255,255,255,0.1); display: flex; align-items: center; justify-content: space-between;">
          <div>
            <div style="font-size: 16px; font-weight: 700; color: #fbbf24;">👑 ${job.name} - ${isEn ? 'Skill Deity Priority Settings' : '核心技能神祇加冕偏好順位'}</div>
            <div style="font-size: 11px; color: #94a3b8; margin-top: 3px;">${isEn ? 'When reaching Lv 20, the helper automatically picks the highest priority Deity among your active skills.' : '國際版專屬機制：當角色達到 Lv 20 彈出神祇加冕視窗時，自動依據此順位為您持有的核心技能賦予神祇！'}</div>
          </div>
          <button id="ro-deity-modal-x" style="background: none; border: none; font-size: 20px; color: #94a3b8; cursor: pointer;">&times;</button>
        </div>
        <div class="ro-modal-body" style="padding: 14px 18px; overflow-y: auto; flex: 1; display: flex; flex-direction: column; gap: 8px;">
          ${rowsHtml}
        </div>
        <div class="ro-modal-footer" style="padding: 12px 18px; border-top: 1px solid rgba(255,255,255,0.1); display: flex; justify-content: space-between; align-items: center; background: rgba(0,0,0,0.2);">
          <div style="font-size: 11px; color: #64748b;">💡 ${isEn ? 'Click to toggle or adjust priority order.' : '點擊按鈕可依序設定優先度順位，首選未持有則遞補下一順位。'}</div>
          <button id="ro-deity-modal-close-btn" class="ro-h-btn-test" style="background: #f59e0b; border: none; color: #000; font-weight: 700; padding: 7px 16px; border-radius: 6px; cursor: pointer;">
            ${isEn ? 'Save & Close' : '💾 儲存並關閉'}
          </button>
        </div>
      </div>
    `;

    document.getElementById('ro-deity-modal-x').onclick = closeSkillDeityModal;
    document.getElementById('ro-deity-modal-close-btn').onclick = closeSkillDeityModal;

    modal.querySelectorAll('[data-deity-act="toggle"]').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const skillName = btn.getAttribute('data-skill');
        const curList = getSkillDeityPreferences(config.selectedJob);
        const idx = curList.indexOf(skillName);
        if (idx !== -1) {
          curList.splice(idx, 1);
        } else {
          curList.push(skillName);
        }
        config.skillDeitySettings[config.selectedJob] = curList;
        saveConfig();
        renderSkillDeityModalContent();
      };
    });
  }

  function openItemsModal() {
    let modal = document.getElementById('ro-helper-items-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ro-helper-items-modal';
      // 🛡️ 阻斷點擊冒泡，防止外部遊戲畫面或全局監聽器搶走焦點造成下拉或彈窗縮回
      modal.addEventListener('mousedown', (e) => e.stopPropagation());
      modal.addEventListener('pointerdown', (e) => e.stopPropagation());
      document.body.appendChild(modal);
    }
    renderItemsModalContent();
    modal.style.display = 'flex';
  }

  function closeItemsModal() {
    const modal = document.getElementById('ro-helper-items-modal');
    if (modal) {
      modal.style.display = 'none';
    }
    config.itemsConfigured = true;
    saveConfig();
    renderJobSkills();
  }

  function renderItemsModalContent(keepScroll = true) {
    const modal = document.getElementById('ro-helper-items-modal');
    if (!modal) return;

    // 記錄當前列表與主體滾動位置，避免重新渲染後跳至頂部
    const prevListScroll = document.getElementById('ro-items-list-container')?.scrollTop || 0;
    const prevBodyScroll = modal.querySelector('.ro-modal-body')?.scrollTop || 0;

    if (!config.itemSettings || typeof config.itemSettings !== 'object') {
      config.itemSettings = {
        focus: ['p_discovery', 'p_greed', 'e_surprise', 'b_plenty', 'g_bulwark'],
        banish: []
      };
    }
    const curFocus = config.itemSettings.focus || [];
    const curBanish = config.itemSettings.banish || [];
    const isEn = config.lang === 'en';

    const slots = [
      { id: 'all', name: isEn ? 'All (51)' : '全部 (51)' },
      { id: 'potion', name: isEn ? 'Potion (12)' : '藥水 (12)' },
      { id: 'elixir', name: isEn ? 'Elixir (10)' : '秘藥 (10)' },
      { id: 'blessing', name: isEn ? 'Blessing (10)' : '祝福 (10)' },
      { id: 'dish', name: isEn ? 'Dish (6)' : '料理 (6)' },
      { id: 'deity', name: IS_HANS_SERVER ? (isEn ? 'Deity (13)' : '神祇 (13)') : (isEn ? 'Artifacts (13)' : '神器 (13)') }
    ];

    let tabsHtml = slots.map(s => {
      const isAct = currentItemSlotFilter === s.id;
      return `<button class="ro-modal-tab ${isAct ? 'active' : ''}" data-slot="${s.id}">${s.name}</button>`;
    }).join('');

    // 過濾道具
    let filteredItems = RUN_ITEMS_DATABASE.filter(it => {
      if (currentItemSlotFilter !== 'all' && it.slot !== currentItemSlotFilter) {
        return false;
      }
      if (currentItemSearchQuery) {
        const q = currentItemSearchQuery.toLowerCase();
        return it.name_zh.toLowerCase().includes(q) ||
               it.name_en.toLowerCase().includes(q) ||
               it.name_es.toLowerCase().includes(q) ||
               it.desc.toLowerCase().includes(q) ||
               it.id.toLowerCase().includes(q);
      }
      return true;
    });

    let itemsHtml = '';
    if (filteredItems.length === 0) {
      itemsHtml = `<div style="text-align: center; padding: 30px; color: #94a3b8; font-size: 13px;">${isEn ? 'No matching items found' : '無相符之關卡道具'}</div>`;
    } else {
      filteredItems.forEach(it => {
        const isFocus = curFocus.includes(it.id) || curFocus.includes(it.name_zh) || curFocus.includes(it.name_en);
        const isBanish = curBanish.includes(it.id) || curBanish.includes(it.name_zh) || curBanish.includes(it.name_en);
        const isNormal = !isFocus && !isBanish;

        const slotBadgeMap = {
          potion: { text: isEn ? 'Potion' : '藥水', color: '#10b981', bg: 'rgba(16, 185, 129, 0.15)' },
          elixir: { text: isEn ? 'Elixir' : '秘藥', color: '#8b5cf6', bg: 'rgba(139, 92, 246, 0.15)' },
          blessing: { text: isEn ? 'Blessing' : '祝福', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.15)' },
          dish: { text: isEn ? 'Dish' : '料理', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.15)' },
          deity: { text: isEn ? 'Deity' : '神祇', color: '#ec4899', bg: 'rgba(236, 72, 153, 0.15)' }
        };
        const sBadge = slotBadgeMap[it.slot] || { text: it.slot, color: '#94a3b8', bg: 'rgba(255,255,255,0.1)' };

        itemsHtml += `
          <div class="ro-modal-skill-row" data-item-id="${it.id}">
            <div class="ro-modal-skill-info">
              <div class="ro-modal-skill-name" style="display: flex; align-items: center; gap: 8px;">
                <span style="font-size: 11px; padding: 2px 6px; border-radius: 4px; background: ${sBadge.bg}; color: ${sBadge.color}; border: 1px solid ${sBadge.color}40; font-weight: 600;">
                  ${sBadge.text}
                </span>
                <b>${isEn ? (it.name_en || it.name_zh) : it.name_zh}</b>
                <small style="color: #94a3b8;">${isEn ? it.name_zh : it.name_en}</small>
              </div>
              <div class="ro-modal-skill-desc" style="color: #cbd5e1; font-size: 12px; margin-top: 3px;">${it.desc}</div>
            </div>
            <div class="ro-modal-skill-actions">
              <button class="ro-modal-btn-act ${isFocus ? 'act-focus' : ''}" data-item-act="focus">
                🎯 ${isEn ? 'Focus' : '專注'}
              </button>
              <button class="ro-modal-btn-act ${isNormal ? 'act-normal' : ''}" data-item-act="normal">
                ⚪ ${isEn ? 'Normal' : '正常'}
              </button>
              <button class="ro-modal-btn-act ${isBanish ? 'act-banish' : ''}" data-item-act="banish">
                🚫 ${isEn ? 'Banish' : '放逐'}
              </button>
            </div>
          </div>
        `;
      });
    }

    modal.innerHTML = `
      <style>
        #ro-helper-items-modal {
          position: fixed;
          top: 0; left: 0; right: 0; bottom: 0;
          z-index: 999999999;
          background: rgba(0, 0, 0, 0.75);
          backdrop-filter: blur(6px);
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Microsoft JhengHei", sans-serif;
          user-select: none;
        }
        .ro-modal-box {
          background: #0f172a;
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 14px;
          width: 620px;
          max-width: 95vw;
          max-height: 88vh;
          display: flex;
          flex-direction: column;
          box-shadow: 0 20px 40px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(168, 85, 247, 0.3);
          overflow: hidden;
          color: #f8fafc;
        }
        .ro-modal-header {
          padding: 12px 18px;
          background: linear-gradient(135deg, #1e1b4b, #0f172a);
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-shrink: 0;
        }
        .ro-modal-header h3 {
          margin: 0;
          font-size: 15px;
          color: #c084fc;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .ro-modal-close-btn {
          background: transparent;
          border: none;
          color: #94a3b8;
          font-size: 18px;
          cursor: pointer;
          line-height: 1;
          padding: 2px 6px;
          border-radius: 4px;
        }
        .ro-modal-close-btn:hover {
          color: white;
          background: rgba(255,255,255,0.1);
        }
        .ro-modal-body {
          padding: 14px 18px;
          overflow-y: auto;
          flex: 1 1 auto;
          min-height: 0;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .ro-modal-tabs {
          display: flex;
          gap: 6px;
          overflow-x: auto;
          overflow-y: hidden;
          padding-bottom: 2px;
          flex-shrink: 0;
          min-height: 32px;
          scrollbar-width: thin;
        }
        .ro-modal-tab {
          background: rgba(255, 255, 255, 0.05);
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: #94a3b8;
          padding: 5px 10px;
          font-size: 12px;
          border-radius: 6px;
          cursor: pointer;
          white-space: nowrap;
          transition: all 0.2s;
          flex-shrink: 0;
          line-height: 1.3;
        }
        .ro-modal-tab.active {
          background: rgba(168, 85, 247, 0.25);
          border-color: #a855f7;
          color: #e9d5ff;
          font-weight: 600;
        }
        .ro-modal-search {
          display: flex;
          gap: 8px;
          flex-shrink: 0;
        }
        .ro-modal-search-input {
          flex: 1;
          background: rgba(0, 0, 0, 0.4);
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 6px;
          padding: 7px 12px;
          color: #f8fafc;
          font-size: 12px;
          outline: none;
        }
        .ro-modal-search-input:focus {
          border-color: #a855f7;
        }
        .ro-modal-presets {
          display: flex;
          gap: 6px;
          align-items: center;
          flex-wrap: wrap;
          flex-shrink: 0;
        }
        .ro-modal-btn-preset {
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: #cbd5e1;
          font-size: 11px;
          padding: 4px 8px;
          border-radius: 6px;
          cursor: pointer;
          transition: all 0.15s;
          white-space: nowrap;
          line-height: 1.3;
        }
        .ro-modal-btn-preset:hover {
          filter: brightness(1.2);
          transform: translateY(-1px);
        }
        .ro-modal-toolbar {
          display: flex;
          gap: 12px;
          background: rgba(30, 41, 59, 0.7);
          padding: 8px 12px;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          align-items: center;
          justify-content: space-between;
          flex-shrink: 0;
        }
        .ro-modal-skill-row {
          background: rgba(30, 41, 59, 0.6);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 8px;
          padding: 8px 12px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
        }
        .ro-modal-skill-info {
          flex: 1;
        }
        .ro-modal-skill-name {
          font-size: 13px;
          display: flex;
          align-items: baseline;
          gap: 6px;
        }
        .ro-modal-skill-name b {
          color: #f1f5f9;
        }
        .ro-modal-skill-name small {
          color: #64748b;
          font-size: 11px;
        }
        .ro-modal-skill-desc {
          font-size: 11px;
          color: #94a3b8;
          margin-top: 2px;
        }
        .ro-modal-skill-actions {
          display: flex;
          gap: 4px;
          background: rgba(0, 0, 0, 0.3);
          padding: 3px;
          border-radius: 6px;
        }
        .ro-modal-btn-act {
          background: transparent;
          border: 1px solid transparent;
          color: #94a3b8;
          padding: 4px 8px;
          font-size: 11px;
          border-radius: 4px;
          cursor: pointer;
          font-weight: 500;
          transition: all 0.15s ease;
        }
        .ro-modal-btn-act:hover {
          color: #f8fafc;
        }
        .ro-modal-btn-act.act-focus {
          background: rgba(16, 185, 129, 0.25);
          border-color: #10b981;
          color: #34d399;
          font-weight: 700;
        }
        .ro-modal-btn-act.act-normal {
          background: rgba(100, 116, 139, 0.3);
          border-color: #64748b;
          color: #cbd5e1;
          font-weight: 600;
        }
        .ro-modal-btn-act.act-banish {
          background: rgba(239, 68, 68, 0.25);
          border-color: #ef4444;
          color: #f87171;
          font-weight: 700;
        }
        .ro-modal-footer {
          padding: 12px 18px;
          background: #1e1b4b;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .ro-modal-btn-primary {
          background: #a855f7;
          color: white;
          border: none;
          padding: 6px 16px;
          border-radius: 6px;
          font-weight: 600;
          font-size: 12px;
          cursor: pointer;
        }
        .ro-modal-btn-primary:hover {
          background: #9333ea;
        }
        .ro-h-switch {
          position: relative;
          display: inline-block;
          width: 36px;
          height: 20px;
        }
        .ro-h-switch input {
          opacity: 0;
          width: 0;
          height: 0;
        }
        .ro-h-slider {
          position: absolute;
          cursor: pointer;
          top: 0; left: 0; right: 0; bottom: 0;
          background-color: #334155;
          transition: .3s;
          border-radius: 20px;
        }
        .ro-h-slider:before {
          position: absolute;
          content: "";
          height: 14px;
          width: 14px;
          left: 3px;
          bottom: 3px;
          background-color: white;
          transition: .3s;
          border-radius: 50%;
        }
        .ro-h-switch input:checked + .ro-h-slider {
          background-color: #a855f7;
        }
        .ro-h-switch input:checked + .ro-h-slider:before {
          transform: translateX(16px);
        }
      </style>

      <div class="ro-modal-box">
        <div class="ro-modal-header">
          <h3>🎒 ${isEn ? 'In-Run Items & Deity Blessings Config' : '關卡道具與神祇百科配置'}</h3>
          <button class="ro-modal-close-btn" id="ro-items-modal-close-btn">✕</button>
        </div>
        <div class="ro-modal-body">
          <div class="ro-modal-tabs" id="ro-items-tabs">
            ${tabsHtml}
          </div>
          <div class="ro-modal-search">
            <input type="text" class="ro-modal-search-input" id="ro-items-search-input" placeholder="${isEn ? 'Search item name, effect...' : '搜尋道具名稱、詞綴、效果關鍵字...'}" value="${currentItemSearchQuery}">
          </div>
          <div class="ro-modal-presets">
            <button class="ro-modal-btn-preset" id="ro-items-preset-farm" style="background: rgba(245, 158, 11, 0.25); border: 1px solid #f59e0b; color: #fde047; font-weight: 700;" title="${isEn ? '4 Loot items (Discovery/Greed/Surprise/Plenty) + Bulwark Deity' : '4 項打寶 (尋寶/貪婪/秘藥/豐饒) + 萬用守護神祇 (堅壁之神)'}">${t('items_farm_preset')}</button>
            <button class="ro-modal-btn-preset" id="ro-items-preset-cd" style="background: rgba(6, 182, 212, 0.2); border: 1px solid #06b6d4; color: #67e8f9; font-weight: 600;" title="${isEn ? 'Cooldown & Cast haste + Deity of Memory' : '技能冷卻縮減與詠唱加速 + 回憶之神'}">${t('items_cd_preset')}</button>
            <button class="ro-modal-btn-preset" id="ro-items-preset-dmg" style="background: rgba(244, 63, 94, 0.2); border: 1px solid #f43f5e; color: #fda4af; font-weight: 600;" title="${isEn ? 'Damage & Crit boost + Deity of War' : '傷害強化與爆擊倍率 + 戰神'}">${t('items_dmg_preset')}</button>
            <button class="ro-modal-btn-preset" id="ro-items-preset-tank" style="background: rgba(16, 185, 129, 0.2); border: 1px solid #10b981; color: #6ee7b7; font-weight: 600;" title="${isEn ? 'HP, Armor, Damage reduction & Regen + Deity of Bulwark' : '生命/護甲/減傷/回血 + 堅壁之神'}">${t('items_tank_preset')}</button>
            <button class="ro-modal-btn-preset" id="ro-items-preset-rec" style="background: rgba(168, 85, 247, 0.2); border: 1px solid #a855f7; color: #e9d5ff; font-weight: 600;" title="${isEn ? 'Balanced core items' : '均衡全面核心配置 (冷卻/傷害/爆擊)'}">${t('items_recommended')}</button>
            <button class="ro-modal-btn-preset" id="ro-items-preset-reset" style="background: rgba(255, 255, 255, 0.08); border: 1px solid rgba(255, 255, 255, 0.15); color: #cbd5e1;" title="${isEn ? 'Clear all focus and banish settings' : '清空所有道具專注與放逐，全數正常抽卡'}">${t('items_reset_all')}</button>
          </div>
          <!-- 🚫 神祇保護開關 (已有神祇時不再更換) -->
          <div class="ro-modal-toolbar">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 12px; font-weight: 600; color: #f43f5e;" title="${t('items_never_replace_deity_tip')}">${t('items_never_replace_deity')}</span>
            </div>
            <label class="ro-h-switch" style="transform: scale(0.85); transform-origin: right center;">
              <input type="checkbox" id="ro-items-never-replace-deity" ${config.neverReplaceDeity ? 'checked' : ''}>
              <span class="ro-h-slider"></span>
            </label>
          </div>
          <div style="display: flex; flex-direction: column; gap: 8px; flex: 1 1 auto; min-height: 120px; max-height: 48vh; overflow-y: auto; padding-right: 4px;" id="ro-items-list-container">
            ${itemsHtml}
          </div>
        </div>
        <div class="ro-modal-footer">
          <div style="font-size: 12px; color: #cbd5e1;">
            🎯 ${isEn ? 'Focus' : '專注'}: <b>${curFocus.length}</b> ${isEn ? '' : '個'} ｜ 🚫 ${isEn ? 'Banish' : '放逐'}: <b>${curBanish.length}</b> ${isEn ? '' : '個'}
          </div>
          <button class="ro-modal-btn-primary" id="ro-items-modal-save-btn">${isEn ? '✔ Save & Close' : '✔ 儲存並關閉'}</button>
        </div>
      </div>
    `;

    // 恢復滾動條位置
    if (keepScroll) {
      const listContainer = document.getElementById('ro-items-list-container');
      if (listContainer && prevListScroll > 0) {
        listContainer.scrollTop = prevListScroll;
      }
      const bodyContainer = modal.querySelector('.ro-modal-body');
      if (bodyContainer && prevBodyScroll > 0) {
        bodyContainer.scrollTop = prevBodyScroll;
      }
    }

    // 標籤頁切換
    modal.querySelectorAll('.ro-modal-tab').forEach(tab => {
      tab.onclick = () => {
        currentItemSlotFilter = tab.dataset.slot;
        renderItemsModalContent(false);
      };
    });

    // 搜尋輸入
    const searchInput = document.getElementById('ro-items-search-input');
    if (searchInput) {
      searchInput.oninput = () => {
        currentItemSearchQuery = searchInput.value.trim();
        renderItemsModalContent(false);
        const inputNow = document.getElementById('ro-items-search-input');
        if (inputNow) {
          inputNow.focus();
          inputNow.selectionStart = inputNow.selectionEnd = inputNow.value.length;
        }
      };
    }

    // 預設核心推薦 (Recommended Focus)
    const recBtn = document.getElementById('ro-items-preset-rec');
    if (recBtn) {
      recBtn.onclick = () => {
        config.itemSettings.focus = ['p_cd', 'p_dmg', 'e_crit', 'b_cd', 'b_dmg'];
        config.itemSettings.banish = [];
        saveConfig();
        renderItemsModalContent(true);
        showToast(isEn ? '⭐ Applied Recommended preset (CD/Dmg/Crit)' : '⭐ 已套用推薦核心配置 (冷卻/傷害/爆擊)', 2000);
      };
    }

    // 打寶核心推薦 (Loot Farming Focus: 4 Loot + Bulwark Deity)
    const farmBtn = document.getElementById('ro-items-preset-farm');
    if (farmBtn) {
      farmBtn.onclick = () => {
        config.itemSettings.focus = ['p_discovery', 'p_greed', 'e_surprise', 'b_plenty', 'g_bulwark'];
        config.itemSettings.banish = [];
        saveConfig();
        renderItemsModalContent(true);
        showToast(isEn ? '💰 Applied Loot Farming preset (4 Loot + Bulwark)' : '💰 已套用打寶專注配置 (4打寶+護甲神祇)', 2000);
      };
    }

    // 技能冷卻專用 (Cooldown Focus)
    const cdBtn = document.getElementById('ro-items-preset-cd');
    if (cdBtn) {
      cdBtn.onclick = () => {
        config.itemSettings.focus = ['p_cd', 'b_cd', 'p_cast', 'b_cast', 'e_cast', 'g_memory'];
        config.itemSettings.banish = [];
        saveConfig();
        renderItemsModalContent(true);
        showToast(isEn ? '⏱️ Applied Cooldown preset (CD/Cast + Memory)' : '⏱️ 已套用技能冷卻配置 (冷卻/詠唱/回憶之神)', 2000);
      };
    }

    // 傷害輸出專用 (Damage Focus)
    const dmgBtn = document.getElementById('ro-items-preset-dmg');
    if (dmgBtn) {
      dmgBtn.onclick = () => {
        config.itemSettings.focus = ['p_dmg', 'b_dmg', 'e_dmg', 'e_crit', 'e_critdmg', 'g_war'];
        config.itemSettings.banish = [];
        saveConfig();
        renderItemsModalContent(true);
        showToast(isEn ? '💥 Applied Damage preset (Dmg/Crit + War)' : '💥 已套用傷害輸出配置 (傷害/爆擊/戰神)', 2000);
      };
    }

    // 肉盾生存專用 (Tank Focus)
    const tankBtn = document.getElementById('ro-items-preset-tank');
    if (tankBtn) {
      tankBtn.onclick = () => {
        config.itemSettings.focus = ['p_hp', 'p_armor', 'e_armor', 'e_hp', 'b_regen', 'g_bulwark'];
        config.itemSettings.banish = [];
        saveConfig();
        renderItemsModalContent(true);
        showToast(isEn ? '🛡️ Applied Tank preset (HP/Armor + Bulwark)' : '🛡️ 已套用肉盾生存配置 (生命/護甲/減傷/堅壁之神)', 2000);
      };
    }

    // 全部正常 (Reset All)
    const resetBtn = document.getElementById('ro-items-preset-reset');
    if (resetBtn) {
      resetBtn.onclick = () => {
        config.itemSettings.focus = [];
        config.itemSettings.banish = [];
        saveConfig();
        renderItemsModalContent(true);
        showToast(isEn ? '⚪ Reset all items to Normal' : '⚪ 已全部恢復正常權重', 2000);
      };
    }

    // 不要替換神祇開關
    const neverReplaceDeityCb = document.getElementById('ro-items-never-replace-deity');
    if (neverReplaceDeityCb) {
      neverReplaceDeityCb.onchange = () => {
        config.neverReplaceDeity = neverReplaceDeityCb.checked;
        if (!config.itemSettings || typeof config.itemSettings !== 'object') {
          config.itemSettings = {};
        }
        config.itemSettings.neverReplaceDeity = neverReplaceDeityCb.checked;
        saveConfig();
        renderJobSkills();
        showToast(config.neverReplaceDeity ? (isEn ? '🚫 Deity protection enabled: will not replace equipped Deity' : '🚫 已開啟神祇保護：已有神祇時不再更換') : (isEn ? 'Deity replacement allowed' : '允許更換神祇'), 2000);
      };
    }

    // 道具狀態按鈕：就地更新樣式與統計，完全不觸發畫面重新渲染，保持滾動位置與操作極度流暢
    modal.querySelectorAll('.ro-modal-skill-row').forEach(row => {
      const itemId = row.dataset.itemId;
      const btns = row.querySelectorAll('.ro-modal-btn-act');
      btns.forEach(btn => {
        btn.onclick = () => {
          const act = btn.dataset.itemAct;

          const itDef = RUN_ITEMS_DATABASE.find(x => x.id === itemId);
          const nameZh = itDef ? itDef.name_zh : '';

          config.itemSettings.focus = (config.itemSettings.focus || []).filter(x => x !== itemId && x !== nameZh);
          config.itemSettings.banish = (config.itemSettings.banish || []).filter(x => x !== itemId && x !== nameZh);

          if (act === 'focus') {
            config.itemSettings.focus.push(itemId);
          } else if (act === 'banish') {
            config.itemSettings.banish.push(itemId);
          }

          saveConfig();

          // 就地切換按鈕狀態樣式
          btns.forEach(b => {
            b.className = 'ro-modal-btn-act';
            if (b.dataset.itemAct === act) {
              b.classList.add(act === 'focus' ? 'act-focus' : act === 'banish' ? 'act-banish' : 'act-normal');
            }
          });

          // 同步底部統計數據
          const curFocus = config.itemSettings.focus || [];
          const curBanish = config.itemSettings.banish || [];
          const footerSummary = modal.querySelector('.ro-modal-footer div');
          if (footerSummary) {
            footerSummary.innerHTML = `🎯 ${isEn ? 'Focus' : '專注'}: <b>${curFocus.length}</b> ${isEn ? '' : '個'} ｜ 🚫 ${isEn ? 'Banish' : '放逐'}: <b>${curBanish.length}</b> ${isEn ? '' : '個'}`;
          }
        };
      });
    });

    // 關閉與儲存按鈕
    const closeBtn = document.getElementById('ro-items-modal-close-btn');
    if (closeBtn) closeBtn.onclick = closeItemsModal;

    const saveBtn = document.getElementById('ro-items-modal-save-btn');
    if (saveBtn) saveBtn.onclick = closeItemsModal;

    modal.onclick = (e) => {
      if (e.target === modal) closeItemsModal();
    };
  }

  // ==========================================
  // 8. 浮動控制面板 (Floating Control Panel)
  // ==========================================

  // ==========================================
  // 8.1 職業技能配置彈窗 (Skills Config Modal)
  // ==========================================
  function openSkillsModal() {
    let modal = document.getElementById('ro-helper-skills-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ro-helper-skills-modal';
      // 🛡️ 阻斷點擊冒泡，防止外部遊戲畫面或全局監聽器搶走焦點造成下拉或彈窗縮回
      modal.addEventListener('mousedown', (e) => e.stopPropagation());
      modal.addEventListener('pointerdown', (e) => e.stopPropagation());
      document.body.appendChild(modal);
    }
    renderSkillsModalContent();
    modal.style.display = 'flex';
  }

  function closeSkillsModal() {
    const modal = document.getElementById('ro-helper-skills-modal');
    if (modal) {
      modal.style.display = 'none';
    }
    config.skillsConfigured = true;
    saveConfig();
    renderJobSkills();
  }

  function renderSkillsModalContent(keepScroll = true) {
    const modal = document.getElementById('ro-helper-skills-modal');
    if (!modal) return;
    const prevBodyScroll = modal.querySelector('.ro-modal-body')?.scrollTop || 0;

    const job = JOB_DATABASE[config.selectedJob];
    if (!job) return;

    const isEn = config.lang === 'en';
    const curCfg = getJobConfig(config.selectedJob);
    const curAffixes = config.preferredAffixes || ['targets', 'cooldown', 'damage'];

    let affixesHtml = AFFIX_DEFINITIONS.map(affix => {
      const isSel = curAffixes.includes(affix.id);
      return `
        <button type="button" class="ro-modal-affix-chip ${isSel ? 'active' : ''}" data-affix="${affix.id}" title="${affix.desc}">
          ${isSel ? '✔ ' : ''}${affix.name}
        </button>
      `;
    }).join('');

    // 取得所有相關技能 (包含一轉與二轉)
    const allSkills = getJobSkills(config.selectedJob);
    const isAdvJob = !!(job.base && JOB_DATABASE[job.base]);
    const baseJob = isAdvJob ? JOB_DATABASE[job.base] : null;

    // 分流為一轉與二轉技能清單
    const baseSkills = [];
    const advSkills = [];

    allSkills.forEach(skill => {
      if (skill.id === 'basic_attack') {
        // 普攻作為通用技能置頂在基礎列
        baseSkills.push(skill);
      } else if (isAdvJob && job.skills && job.skills.some(s => s.name === skill.name)) {
        advSkills.push(skill);
      } else {
        baseSkills.push(skill);
      }
    });

    const renderSkillRow = (skill) => {
      const isFocus = (curCfg.focus || []).includes(skill.name);
      const isBanish = (curCfg.banish || []).includes(skill.name);
      const isNormal = !isFocus && !isBanish;

      return `
        <div class="ro-modal-skill-row" data-skill="${skill.name}">
          <div class="ro-modal-skill-info">
            <div class="ro-modal-skill-name">
              <b>${isEn ? (skill.en || skill.name) : skill.name}</b>
              <small>${isEn ? skill.name : skill.en}</small>
            </div>
            <div class="ro-modal-skill-desc">${skill.desc}</div>
          </div>
          <div class="ro-modal-skill-actions">
            <button class="ro-modal-btn-act ${isFocus ? 'act-focus' : ''}" data-act="focus">
              ⭐ ${isEn ? 'Preferred' : '優先'}
            </button>
            <button class="ro-modal-btn-act ${isNormal ? 'act-normal' : ''}" data-act="normal">
              ⚪ ${isEn ? 'Normal' : '正常'}
            </button>
            <button class="ro-modal-btn-act ${isBanish ? 'act-banish' : ''}" data-act="banish">
              🚫 ${isEn ? 'Avoid' : '不選'}
            </button>
          </div>
        </div>
      `;
    };

    let skillsHtml = '';
    let tabsHeaderHtml = '';

    if (isAdvJob && baseJob) {
      // 二轉職業：提供快捷 Tab 切換一轉與二轉技能
      tabsHeaderHtml = `
        <div class="ro-modal-tabs" style="display: flex; gap: 8px; margin: 6px 0 10px; border-bottom: 1px solid rgba(255,255,255,0.1); padding-bottom: 6px;">
          <button type="button" class="ro-modal-tab-btn active" data-tab="adv" style="padding: 6px 14px; font-size: 12px; font-weight: 700; border-radius: 6px; cursor: pointer; border: 1px solid #38bdf8; background: rgba(56, 189, 248, 0.2); color: #38bdf8;">
            ${job.icon} ${isEn ? (job.name || '2nd Class') : '二轉：' + job.name.split(' (')[0]} (${advSkills.length})
          </button>
          <button type="button" class="ro-modal-tab-btn" data-tab="base" style="padding: 6px 14px; font-size: 12px; font-weight: 600; border-radius: 6px; cursor: pointer; border: 1px solid rgba(255,255,255,0.15); background: rgba(30, 41, 59, 0.6); color: #94a3b8;">
            ${baseJob.icon} ${isEn ? (baseJob.name || '1st Class') : '一轉：' + baseJob.name.split(' (')[0]} (${baseSkills.length})
          </button>
          <button type="button" class="ro-modal-tab-btn" data-tab="all" style="padding: 6px 14px; font-size: 12px; font-weight: 600; border-radius: 6px; cursor: pointer; border: 1px solid rgba(255,255,255,0.15); background: rgba(30, 41, 59, 0.6); color: #94a3b8;">
            📑 ${isEn ? 'All Skills' : '全部技能'} (${allSkills.length})
          </button>
        </div>
      `;

      skillsHtml = `
        <div class="ro-tab-pane ro-tab-adv" style="display: flex; flex-direction: column; gap: 8px;">
          <div style="font-size: 11px; font-weight: 600; color: #38bdf8; padding: 2px 4px;">⚡ ${isEn ? '2nd Class Advanced Skills' : '二轉專屬進階技能'}</div>
          ${advSkills.map(renderSkillRow).join('')}
        </div>
        <div class="ro-tab-pane ro-tab-base" style="display: none; flex-direction: column; gap: 8px;">
          <div style="font-size: 11px; font-weight: 600; color: #a78bfa; padding: 2px 4px;">🌱 ${isEn ? '1st Class Basic Skills' : '一轉繼承基礎技能'}</div>
          ${baseSkills.map(renderSkillRow).join('')}
        </div>
        <div class="ro-tab-pane ro-tab-all" style="display: none; flex-direction: column; gap: 8px;">
          <div style="font-size: 11px; font-weight: 600; color: #38bdf8; padding: 2px 4px;">⚡ ${isEn ? '2nd Class Advanced Skills' : '二轉專屬進階技能'}</div>
          ${advSkills.map(renderSkillRow).join('')}
          <div style="font-size: 11px; font-weight: 600; color: #a78bfa; padding: 6px 4px 2px; border-top: 1px dashed rgba(255,255,255,0.1); margin-top: 6px;">🌱 ${isEn ? '1st Class Basic Skills' : '一轉繼承基礎技能'}</div>
          ${baseSkills.map(renderSkillRow).join('')}
        </div>
      `;
    } else {
      // 一轉基礎職業
      skillsHtml = `
        <div style="display: flex; flex-direction: column; gap: 8px;">
          ${allSkills.map(renderSkillRow).join('')}
        </div>
      `;
    }

    const headerTitle = isEn ? `<h3>${job.icon} ${job.name} Skill Strategy</h3>` : `<h3>${job.icon} ${job.name} 技能策略配置</h3>`;
    const hintHtml = isEn ?
      `💡 <b>Game Mechanics</b>: Only class skills will appear for upgrades in this run. Select strategy for each skill:<br>
      <span style="color: #34d399;">【⭐ Preferred】</span> High priority core skills (Focus x3 rate) ｜ <span style="color: #f87171;">【🚫 Avoid】</span> Excluded skills (Auto-banish when slots full / Reroll deck) ｜ <span style="color: #cbd5e1;">【⚪ Normal】</span> Standard skills` :
      `💡 <b>遊戲機制</b>：本局升級只會出現當前職業技能。請點選各技能策略：<br>
      <span style="color: #34d399;">【⭐ 優先】</span> 核心優先技能 (抽到先 Focus x3，滿槽全力選) ｜ <span style="color: #f87171;">【🚫 不選】</span> 絕對不選 (三張皆不選全刷 / 滿槽放逐濾牌) ｜ <span style="color: #cbd5e1;">【⚪ 正常】</span> 未滿槽先選以開槽`;

    const secSkillTitle = isEn ? '⚔️ Class Skill Strategy (Preferred / Avoid)' : '⚔️ 職業專屬技能策略 (優先 / 不選)';
    const secAffixTitle = isEn ? '✨ Upgrade Affix Preferences (Order by Priority)' : '✨ 升級詞綴偏好優先順序 (Affix Preferences)';
    const affixSubHint = isEn ? 'Click to toggle, preferred affixes will be selected first' : '點擊切換，抽到偏好詞綴優先選取';
    const resetBtnText = isEn ? '⚡ Reset Defaults' : '⚡ 恢復預設';
    const saveBtnText = isEn ? '💾 Save & Close' : '💾 儲存並關閉';

    modal.innerHTML = `
      <style>
        #ro-helper-skills-modal {
          position: fixed;
          top: 0; left: 0; right: 0; bottom: 0;
          z-index: 999999999;
          background: rgba(0, 0, 0, 0.75);
          backdrop-filter: blur(6px);
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Microsoft JhengHei", sans-serif;
          user-select: none;
        }
        .ro-modal-box {
          background: #0f172a;
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 14px;
          width: 520px;
          max-width: 95vw;
          max-height: 85vh;
          display: flex;
          flex-direction: column;
          box-shadow: 0 20px 40px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(14, 165, 233, 0.3);
          overflow: hidden;
          color: #f8fafc;
        }
        .ro-modal-header {
          padding: 12px 18px;
          background: linear-gradient(135deg, #1e293b, #0f172a);
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .ro-modal-header h3 {
          margin: 0;
          font-size: 15px;
          color: #38bdf8;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .ro-modal-close-btn {
          background: transparent;
          border: none;
          color: #94a3b8;
          font-size: 18px;
          cursor: pointer;
          line-height: 1;
          padding: 2px 6px;
          border-radius: 4px;
        }
        .ro-modal-close-btn:hover {
          color: white;
          background: rgba(255,255,255,0.1);
        }
        .ro-modal-sub {
          padding: 8px 18px;
          background: rgba(0, 0, 0, 0.35);
          font-size: 11px;
          color: #94a3b8;
          line-height: 1.5;
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
        }
        .ro-modal-body {
          padding: 12px 18px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .ro-modal-skill-row {
          background: rgba(30, 41, 59, 0.6);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 8px;
          padding: 8px 12px;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
        }
        .ro-modal-skill-info {
          flex: 1;
        }
        .ro-modal-skill-name {
          font-size: 13px;
          display: flex;
          align-items: baseline;
          gap: 6px;
        }
        .ro-modal-skill-name b {
          color: #f1f5f9;
        }
        .ro-modal-skill-name small {
          color: #64748b;
          font-size: 11px;
        }
        .ro-modal-skill-desc {
          font-size: 11px;
          color: #94a3b8;
          margin-top: 2px;
        }
        .ro-modal-skill-actions {
          display: flex;
          gap: 4px;
          background: rgba(0, 0, 0, 0.3);
          padding: 3px;
          border-radius: 6px;
        }
        .ro-modal-btn-act {
          background: transparent;
          border: 1px solid transparent;
          color: #94a3b8;
          padding: 4px 8px;
          font-size: 11px;
          border-radius: 4px;
          cursor: pointer;
          font-weight: 500;
          transition: all 0.15s ease;
        }
        .ro-modal-btn-act:hover {
          color: #f8fafc;
        }
        .ro-modal-btn-act.act-focus {
          background: rgba(16, 185, 129, 0.25);
          border-color: #10b981;
          color: #34d399;
          font-weight: 700;
        }
        .ro-modal-btn-act.act-normal {
          background: rgba(100, 116, 139, 0.3);
          border-color: #64748b;
          color: #cbd5e1;
          font-weight: 600;
        }
        .ro-modal-btn-act.act-banish {
          background: rgba(239, 68, 68, 0.25);
          border-color: #ef4444;
          color: #f87171;
          font-weight: 700;
        }
        .ro-modal-affixes-wrap {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-top: 6px;
        }
        .ro-modal-affix-chip {
          background: rgba(30, 41, 59, 0.7);
          border: 1px solid rgba(255, 255, 255, 0.12);
          color: #94a3b8;
          padding: 5px 10px;
          font-size: 11px;
          border-radius: 6px;
          cursor: pointer;
          font-weight: 600;
          transition: all 0.15s ease;
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .ro-modal-affix-chip:hover {
          border-color: rgba(56, 189, 248, 0.5);
          color: #f1f5f9;
        }
        .ro-modal-affix-chip.active {
          background: rgba(14, 165, 233, 0.25);
          border-color: #38bdf8;
          color: #38bdf8;
          box-shadow: 0 0 8px rgba(56, 189, 248, 0.25);
        }
        .ro-modal-footer {
          padding: 12px 18px;
          background: rgba(15, 23, 42, 0.9);
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .ro-modal-footer-summary {
          font-size: 11px;
          color: #94a3b8;
        }
        .ro-modal-footer-summary b {
          color: #38bdf8;
        }
        .ro-modal-btn-primary {
          background: #0284c7;
          border: none;
          color: white;
          padding: 6px 16px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 12px;
          font-weight: 600;
        }
        .ro-modal-btn-primary:hover {
          background: #0369a1;
        }
        .ro-modal-btn-reset {
          background: transparent;
          border: 1px solid #64748b;
          color: #94a3b8;
          padding: 6px 12px;
          border-radius: 6px;
          cursor: pointer;
          font-size: 12px;
        }
        .ro-modal-btn-reset:hover {
          color: white;
          border-color: white;
        }
      </style>

      <div class="ro-modal-box">
        <div class="ro-modal-header" style="display: flex; justify-content: space-between; align-items: center; gap: 10px;">
          <div style="display: flex; align-items: center; gap: 10px; flex: 1;">
            ${headerTitle}
            <button type="button" id="ro-modal-job-switch-btn" style="background: rgba(14, 165, 233, 0.2); border: 1px solid #38bdf8; border-radius: 6px; padding: 4px 10px; color: #38bdf8; font-size: 11.5px; font-weight: 700; cursor: pointer; display: flex; align-items: center; gap: 6px;">
              <span>🎭 ${isEn ? 'Switch Class' : '切換職業'} ▾</span>
            </button>
          </div>
          <button class="ro-modal-close-btn" id="ro-modal-x-btn">✕</button>
        </div>
        <div class="ro-modal-sub">
          ${hintHtml}
        </div>
        <div class="ro-modal-body">
          <!-- 全域選卡與特權行為開關 (級別優先 / 優先填滿技能) -->
          <div class="ro-modal-toolbar" style="display: flex; gap: 12px; margin-bottom: 12px; background: rgba(30, 41, 59, 0.7); padding: 8px 12px; border-radius: 8px; border: 1px solid rgba(255, 255, 255, 0.1); align-items: center; justify-content: space-between;">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span style="font-size: 12px; font-weight: 600; color: #fde047;" title="${t('modal_rarity_first_tip')}">${t('modal_rarity_first')}</span>
              <label class="ro-h-switch" style="transform: scale(0.85); transform-origin: left center;">
                <input type="checkbox" id="ro-modal-rarity-first" ${config.prioritizeRarity ? 'checked' : ''}>
                <span class="ro-h-slider"></span>
              </label>
            </div>

          </div>

          <div style="display: flex; justify-content: space-between; align-items: center;">
            <div style="font-size: 12px; font-weight: 700; color: #38bdf8; margin-bottom: 2px;">
              ${secSkillTitle}
            </div>
          </div>
          <!-- 職業切換方塊清單 (點擊切換職業按鈕展開) -->
          <div id="ro-modal-job-drawer" style="display: none; background: rgba(15, 23, 42, 0.95); border: 1px solid rgba(56, 189, 248, 0.35); border-radius: 8px; padding: 10px; margin-bottom: 10px; box-shadow: 0 4px 16px rgba(0,0,0,0.5);">
            <div style="font-size: 10.5px; font-weight: 700; color: #94a3b8; margin-bottom: 6px;">🌱 ${isEn ? '1st Classes (Basic)' : '一轉基礎職業'}</div>
            <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 10px;">
              ${[
                ['swordsman', '⚔️ 劍士'], ['mage', '🔮 魔法師'], ['archer', '🏹 弓箭手'], ['acolyte', '✝️ 服事'],
                ['thief', '🗡️ 盜賊'], ['merchant', '💰 商人'], ['taekwon', '🥋 跆拳'], ['ninja', '🥷 忍者'], ['gunslinger', '🔫 神槍手']
              ].map(([k, name]) => {
                const isSel = config.selectedJob === k;
                return `<button type="button" class="ro-modal-job-chip-btn ${isSel ? 'active' : ''}" data-job="${k}" style="padding: 6px 4px; font-size: 11px; font-weight: 600; cursor: pointer; border-radius: 6px; border: 1px solid ${isSel ? '#38bdf8' : 'rgba(255,255,255,0.12)'}; background: ${isSel ? 'rgba(56, 189, 248, 0.25)' : 'rgba(30, 41, 59, 0.6)'}; color: ${isSel ? '#38bdf8' : '#cbd5e1'}; text-align: center; white-space: nowrap;">${name}</button>`;
              }).join('')}
            </div>

            <div style="font-size: 10.5px; font-weight: 700; color: #a78bfa; margin-bottom: 6px;">⚡ ${isEn ? '2nd Classes (Advanced)' : '二轉進階職業'}</div>
            <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px;">
              ${[
                ['knight', '🐎 騎士'], ['crusader', '🛡️ 十字軍'], ['wizard', '🧙‍♂️ 巫師'], ['sage', '📖 賢者'],
                ['hunter', '🦅 獵人'], ['bard', '🎵 詩人/舞孃'], ['priest', '✨ 祭司'], ['monk', '🥋 武僧'],
                ['assassin', '🗡️ 刺客'], ['rogue', '🎭 流氓'], ['blacksmith', '🔨 鐵匠'], ['alchemist', '🧪 鍊金'],
                ['star_gladiator', '☀️ 拳聖'], ['soul_linker', '👻 悟靈士']
              ].map(([k, name]) => {
                const isSel = config.selectedJob === k;
                return `<button type="button" class="ro-modal-job-chip-btn ${isSel ? 'active' : ''}" data-job="${k}" style="padding: 6px 4px; font-size: 11px; font-weight: 600; cursor: pointer; border-radius: 6px; border: 1px solid ${isSel ? '#a78bfa' : 'rgba(255,255,255,0.12)'}; background: ${isSel ? 'rgba(167, 139, 250, 0.25)' : 'rgba(30, 41, 59, 0.6)'}; color: ${isSel ? '#c084fc' : '#cbd5e1'}; text-align: center; white-space: nowrap;">${name}</button>`;
              }).join('')}
            </div>
          </div>
          ${tabsHeaderHtml}
          ${skillsHtml}

          <div style="font-size: 12px; font-weight: 700; color: #38bdf8; margin-top: 10px; border-top: 1px solid rgba(255,255,255,0.08); padding-top: 10px; display: flex; justify-content: space-between; align-items: baseline;">
            <span>${secAffixTitle}</span>
            <small style="color: #94a3b8; font-size: 11px; font-weight: 400;">${affixSubHint}</small>
          </div>
          <div class="ro-modal-affixes-wrap">
            ${affixesHtml}
          </div>
        </div>
        <div class="ro-modal-footer">
          <div class="ro-modal-footer-summary" id="ro-modal-foot-sum">
            ⭐ ${isEn ? 'Preferred' : '優先'}: <b>${curCfg.focus.length}</b> ${isEn ? '' : '個'} ｜ 🚫 ${isEn ? 'Avoid' : '不選'}: <b>${curCfg.banish.length}</b> ${isEn ? '' : '個'} ｜ ✨ ${isEn ? 'Affixes' : '詞綴'}: <b>${curAffixes.length}</b> ${isEn ? '' : '項'}
          </div>
          <div style="display: flex; gap: 8px;">
            <button class="ro-modal-btn-reset" id="ro-modal-reset-btn">${resetBtnText}</button>
            <button class="ro-modal-btn-primary" id="ro-modal-done-btn">${saveBtnText}</button>
          </div>
        </div>
      </div>
    `;

    if (keepScroll && prevBodyScroll > 0) {
      const bodyContainer = modal.querySelector('.ro-modal-body');
      if (bodyContainer) {
        bodyContainer.scrollTop = prevBodyScroll;
      }
    }

    document.getElementById('ro-modal-x-btn').onclick = closeSkillsModal;
    document.getElementById('ro-modal-done-btn').onclick = closeSkillsModal;

    // Tab 切換監聽 (一轉 / 二轉 / 全部)
    modal.querySelectorAll('.ro-modal-tab-btn').forEach(tabBtn => {
      tabBtn.onclick = () => {
        const tabType = tabBtn.dataset.tab;
        modal.querySelectorAll('.ro-modal-tab-btn').forEach(b => {
          b.classList.remove('active');
          b.style.borderColor = 'rgba(255,255,255,0.15)';
          b.style.background = 'rgba(30, 41, 59, 0.6)';
          b.style.color = '#94a3b8';
        });
        tabBtn.classList.add('active');
        tabBtn.style.borderColor = '#38bdf8';
        tabBtn.style.background = 'rgba(56, 189, 248, 0.2)';
        tabBtn.style.color = '#38bdf8';

        modal.querySelectorAll('.ro-tab-pane').forEach(pane => {
          pane.style.display = 'none';
        });
        const targetPane = modal.querySelector(`.ro-tab-${tabType}`);
        if (targetPane) {
          targetPane.style.display = 'flex';
        }
      };
    });

    const modalJobSwitchBtn = document.getElementById('ro-modal-job-switch-btn');
    const modalJobDrawer = document.getElementById('ro-modal-job-drawer');
    if (modalJobSwitchBtn && modalJobDrawer) {
      modalJobSwitchBtn.onclick = () => {
        const isShown = modalJobDrawer.style.display !== 'none';
        modalJobDrawer.style.display = isShown ? 'none' : 'block';
      };
    }

    modal.querySelectorAll('.ro-modal-job-chip-btn').forEach(btn => {
      btn.onclick = () => {
        const newJob = btn.dataset.job;
        if (newJob && config.selectedJob !== newJob) {
          config.selectedJob = newJob;
          saveConfig();
          renderSkillsModalContent(false);
          renderJobSkills();
        }
      };
    });

    const rarityFirstCb = document.getElementById('ro-modal-rarity-first');
    if (rarityFirstCb) {
      rarityFirstCb.onchange = () => {
        config.prioritizeRarity = rarityFirstCb.checked;
        saveConfig();
      };
    }



    document.getElementById('ro-modal-reset-btn').onclick = () => {
      const def = DEFAULT_JOB_SETTINGS[config.selectedJob] || { focus: [], banish: [] };
      config.jobSettings[config.selectedJob] = JSON.parse(JSON.stringify(def));
      config.preferredAffixes = ['targets', 'cooldown', 'damage'];
      config.prioritizeRarity = true;
      config.banishOnlyWhenSlotsFull = true;
      saveConfig();
      renderSkillsModalContent(true);
    };

    // 詞綴晶片點選切換
    modal.querySelectorAll('.ro-modal-affix-chip').forEach(chip => {
      chip.onclick = () => {
        const affixId = chip.dataset.affix;
        if (!config.preferredAffixes) config.preferredAffixes = [];
        if (config.preferredAffixes.includes(affixId)) {
          config.preferredAffixes = config.preferredAffixes.filter(id => id !== affixId);
        } else {
          config.preferredAffixes.push(affixId);
        }
        saveConfig();
        renderSkillsModalContent(true);
      };
    });

    // 綁定各技能 Focus / Normal / Banish 按鈕 (支援在各 Tab 間同步相同技能的勾選狀態)
    modal.querySelectorAll('.ro-modal-skill-row').forEach(row => {
      const skillName = row.dataset.skill;
      const btns = row.querySelectorAll('.ro-modal-btn-act');
      btns.forEach(btn => {
        btn.onclick = () => {
          const act = btn.dataset.act;
          const cfg = getJobConfig(config.selectedJob);

          // 移除舊狀態
          cfg.focus = (cfg.focus || []).filter(s => s !== skillName);
          cfg.banish = (cfg.banish || []).filter(s => s !== skillName);

          if (act === 'focus') {
            cfg.focus.push(skillName);
          } else if (act === 'banish') {
            cfg.banish.push(skillName);
          }

          // 同步關鍵字
          config.focusKeywords = cfg.focus.join(', ');
          config.banishKeywords = cfg.banish.join(', ');

          saveConfig();

          // 同步更新畫面上所有同名技能 row 的樣式 (因 "全部技能" 分頁亦可能包含該技能)
          modal.querySelectorAll(`.ro-modal-skill-row[data-skill="${skillName}"]`).forEach(targetRow => {
            targetRow.querySelectorAll('.ro-modal-btn-act').forEach(b => {
              b.className = 'ro-modal-btn-act';
              if (b.dataset.act === act) {
                b.classList.add(act === 'focus' ? 'act-focus' : act === 'banish' ? 'act-banish' : 'act-normal');
              }
            });
          });

          const footSum = document.getElementById('ro-modal-foot-sum');
          if (footSum) {
            footSum.innerHTML = `⭐ ${isEn ? 'Preferred' : '優先'}: <b>${cfg.focus.length}</b> ${isEn ? '' : '個'} ｜ 🚫 ${isEn ? 'Avoid' : '不選'}: <b>${cfg.banish.length}</b> ${isEn ? '' : '個'} ｜ ✨ ${isEn ? 'Affixes' : '詞綴'}: <b>${curAffixes.length}</b> ${isEn ? '' : '項'}`;
          }
        };
      });
    });
  }

  /**
   * 🗺️ 取得出發設定摘要文字 (用於主面板即時 TextView 展示)
   */
  function getStageDifficultySummary() {
    const isEn = config.lang === 'en';
    const curStage = STAGES_CONFIG.find(s => s.id === config.targetStage) || STAGES_CONFIG[0];
    const stageName = isEn ? (curStage.en || curStage.name) : curStage.name;
    let stageShort = stageName.replace(/^[0-9]+\.\s*/, '').replace(/（.*）|\(.*?\)/g, '').trim();
    if (curStage.id === 'auto') stageShort = isEn ? 'Auto Latest' : '自動最新';

    let lapText = '';
    if (IS_HANS_SERVER) {
      if (config.targetLap === -1) {
        lapText = isEn ? 'Auto Lap' : '自動最新周目';
      } else if (config.targetLap === 0) {
        lapText = isEn ? 'Current Lap' : '當前周目';
      } else {
        lapText = isEn ? `Lap ${config.targetLap}` : `${config.targetLap}周目`;
      }
    }

    let levelUpText = '';
    if (isAnyAccumulateMode()) {
      const mode = config.bankTriggerMode || 'immediate';
      let freq = isEn ? 'Instant' : '即開';
      if (mode === 'linear') freq = isEn ? 'Linear' : '線性';
      if (mode === 'interval_30') freq = '30s';
      if (mode === 'interval_60') freq = '60s';
      const typeLabel = isSkillAccumulateMode() && isChestAccumulateMode()
        ? (isEn ? 'Bank All' : '全部累積')
        : (isChestAccumulateMode() ? (isEn ? 'Bank Chest' : '寶箱累積') : (isEn ? 'Bank Skill' : '技能累積'));
      levelUpText = `📦 ${typeLabel}(${freq})`;
    } else {
      levelUpText = isEn ? '⚡ Instant' : '⚡ 立即';
    }

    let modeSpeedText = '';
    if (!IS_HANS_SERVER) {
      const modeStr = config.departureMode === 'easy' ? (isEn ? 'Easy' : '簡單') : (isEn ? 'Normal' : '正常');
      const spdStr = `x${config.departureSpeed || 3}`;
      modeSpeedText = ` ｜ 🎮 ${modeStr} (${spdStr})`;
    }

    let diffText = '';
    if (config.customDiffEnabled && config.difficulty) {
      if (IS_HANS_SERVER && config.difficulty.tier) {
        diffText = `⚔️ Lv.${Math.round(config.difficulty.tier)} (${Math.round(config.difficulty.count * 100)}%)`;
      } else {
        diffText = `⚔️ ${Math.round(config.difficulty.count * 100)}%`;
      }
    } else {
      diffText = isEn ? '⚔️ Standard' : '⚔️ 標準';
    }

    if (IS_HANS_SERVER) {
      return `${stageShort} ｜ ${lapText} ｜ ${levelUpText} ｜ ${diffText}`;
    } else {
      return `${stageShort}${modeSpeedText} ｜ ${levelUpText} ｜ ${diffText}`;
    }
  }

  function updateStageSummaryTextView() {
    const tv = document.getElementById('ro-h-stage-summary-text');
    if (tv) {
      tv.textContent = getStageDifficultySummary();
    }
  }

  // ==========================================
  // 8.2 出發關卡、周目與難度配置彈窗 (Stage, Lap & Difficulty Modal)
  // ==========================================
  function openDifficultyModal() {
    let modal = document.getElementById('ro-helper-difficulty-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ro-helper-difficulty-modal';
      // 🛡️ 阻斷點擊冒泡，防止外部遊戲畫面或全局監聽器搶走焦點造成下拉或彈窗縮回
      modal.addEventListener('mousedown', (e) => e.stopPropagation());
      modal.addEventListener('pointerdown', (e) => e.stopPropagation());
      document.body.appendChild(modal);
    }
    renderDifficultyModalContent();
    modal.style.display = 'flex';
  }

  function closeDifficultyModal() {
    const modal = document.getElementById('ro-helper-difficulty-modal');
    if (modal) {
      modal.style.display = 'none';
    }
    saveConfig();
    updateUIElementsFromConfig();
    updateStageSummaryTextView();
  }

  function updateUIElementsFromConfig() {
    const jobCurrTitle = document.getElementById('ro-h-job-curr-title');
    if (jobCurrTitle) {
      const jInfo = JOB_DATABASE[config.selectedJob];
      jobCurrTitle.textContent = `${jInfo?.icon || '🎭'} ${jInfo?.name || config.selectedJob}`;
    }

    updateStageSummaryTextView();
  }

  function renderDifficultyModalContent() {
    const modal = document.getElementById('ro-helper-difficulty-modal');
    if (!modal) return;

    if (!config.difficulty) {
      config.difficulty = { count: 1.0, damage: 1.0, hp: 1.0, speed: 1.0, events: 1.0, tier: 1 };
    }
    if (config.difficulty.tier === undefined) config.difficulty.tier = 1;

    const isEn = config.lang === 'en';
    const diff = config.difficulty;
    const isAccumulateSkill = config.levelUpMode === 'accumulate' || config.levelUpMode === 'accumulate_skill';
    const isAccumulateChest = config.levelUpMode === 'accumulate_chest';
    const isAccumulateAll = config.levelUpMode === 'accumulate_all';
    const isAccumulate = isAccumulateSkill || isAccumulateChest || isAccumulateAll;
    const isInstant = !isAccumulate;
    const isCustom = !!config.customDiffEnabled;
    const tierVal = Math.round(diff.tier) || 1;

    modal.innerHTML = `
      <style>
        #ro-helper-difficulty-modal {
          position: fixed;
          top: 0; left: 0; right: 0; bottom: 0;
          z-index: 999999999;
          background: rgba(0, 0, 0, 0.75);
          backdrop-filter: blur(6px);
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Microsoft JhengHei", sans-serif;
          user-select: none;
        }
        .ro-diff-box {
          background: #0f172a;
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 14px;
          width: 520px;
          max-width: 95vw;
          max-height: 88vh;
          display: flex;
          flex-direction: column;
          box-shadow: 0 20px 40px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(14, 165, 233, 0.3);
          overflow: hidden;
          color: #f8fafc;
        }
        .ro-diff-header {
          padding: 12px 18px;
          background: linear-gradient(135deg, #1e293b, #0f172a);
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .ro-diff-title {
          font-weight: 700;
          font-size: 15px;
          color: #38bdf8;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .ro-diff-close-x {
          background: transparent;
          border: none;
          color: #94a3b8;
          font-size: 20px;
          cursor: pointer;
          line-height: 1;
          padding: 4px;
        }
        .ro-diff-close-x:hover {
          color: #f8fafc;
        }
        .ro-diff-body {
          padding: 16px 20px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 16px;
        }
        .ro-diff-section-title {
          font-size: 13px;
          font-weight: 700;
          color: #e2e8f0;
          margin-bottom: 8px;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .ro-diff-cards-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
        }
        .ro-diff-card {
          background: rgba(30, 41, 59, 0.6);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 8px;
          padding: 10px 12px;
          cursor: pointer;
          transition: all 0.2s ease;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .ro-diff-card:hover {
          background: rgba(30, 41, 59, 0.9);
          border-color: rgba(56, 189, 248, 0.4);
        }
        .ro-diff-card.active {
          background: rgba(14, 165, 233, 0.15);
          border-color: #38bdf8;
          box-shadow: 0 0 12px rgba(56, 189, 248, 0.25);
        }
        .ro-diff-card-title {
          font-weight: 700;
          font-size: 13px;
          color: #f8fafc;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .ro-diff-card.active .ro-diff-card-title {
          color: #38bdf8;
        }
        .ro-diff-card-desc {
          font-size: 11px;
          color: #94a3b8;
          line-height: 1.35;
        }
        .ro-diff-select-input {
          width: 100%;
          background: #1e293b;
          border: 1px solid rgba(255, 255, 255, 0.15);
          color: #f8fafc;
          border-radius: 6px;
          padding: 7px 10px;
          font-size: 12px;
          outline: none;
          box-sizing: border-box;
        }
        .ro-diff-select-input:focus {
          border-color: #38bdf8;
        }
        .ro-diff-slider-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 6px 0;
          font-size: 12px;
          gap: 12px;
        }
        .ro-diff-slider-label {
          width: 140px;
          color: #cbd5e1;
          display: flex;
          align-items: center;
          gap: 6px;
          flex-shrink: 0;
        }
        .ro-diff-slider-input {
          flex: 1;
          height: 6px;
          accent-color: #38bdf8;
          cursor: pointer;
        }
        .ro-diff-slider-val {
          width: 50px;
          text-align: right;
          font-weight: 700;
          color: #38bdf8;
          font-size: 12px;
        }
        .ro-diff-presets {
          display: flex;
          gap: 8px;
          margin-top: 6px;
        }
        .ro-diff-preset-btn {
          flex: 1;
          background: rgba(51, 65, 85, 0.6);
          border: 1px solid rgba(255, 255, 255, 0.1);
          color: #cbd5e1;
          border-radius: 6px;
          padding: 6px;
          font-size: 11px;
          cursor: pointer;
          transition: all 0.2s;
        }
        .ro-diff-preset-btn:hover {
          background: rgba(56, 189, 248, 0.2);
          border-color: #38bdf8;
          color: #fff;
        }
        .ro-diff-footer {
          padding: 12px 20px;
          background: #1e293b;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          justify-content: flex-end;
          gap: 10px;
        }
        .ro-diff-btn-save {
          background: #0284c7;
          border: none;
          color: white;
          border-radius: 6px;
          padding: 8px 18px;
          font-size: 13px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.2s;
        }
        .ro-diff-btn-save:hover {
          background: #0369a1;
        }
      </style>

      <div class="ro-diff-box">
        <div class="ro-diff-header">
          <div class="ro-diff-title">
            <span>🗺️ ${isEn ? 'Stage & Difficulty Configuration' : '出發關卡、周目與難度配置'}</span>
          </div>
          <button class="ro-diff-close-x" id="ro-diff-close-x">✕</button>
        </div>

        <div class="ro-diff-body">
          <!-- 1. 目標挑戰關卡與台版周目選擇 -->
          <div>
            <div class="ro-diff-section-title" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <span>🗺️ ${isEn ? 'Target Stage Selection' : '目標挑戰關卡 (Target Stage)'}</span>
              <small style="color: #64748b; font-size: 11px;">${isEn ? 'Scroll / Click to select' : '可水平滑動 ｜ 點擊切換關卡'}</small>
            </div>
            <div class="ro-diff-stage-cards-container" id="ro-modal-stage-cards" style="display: flex; gap: 8px; overflow-x: auto; overflow-y: hidden; padding: 4px 2px 10px; scrollbar-width: thin; scroll-behavior: smooth;">
              ${STAGES_CONFIG.filter(s => !IS_HANS_SERVER || !config.targetChapter || s.id === 'auto' || s.chapter === config.targetChapter).map(s => {
                const isSelected = config.targetStage === s.id;
                const isAuto = s.id === 'auto';
                const isFest = s.id === 'louyang';
                const borderCol = isSelected ? '#38bdf8' : 'rgba(255, 255, 255, 0.12)';
                const bgCol = isSelected ? 'rgba(56, 189, 248, 0.22)' : 'rgba(30, 41, 59, 0.6)';
                const shadow = isSelected ? '0 0 10px rgba(56, 189, 248, 0.35)' : 'none';
                const titleCol = isSelected ? '#38bdf8' : (isAuto ? '#34d399' : (isFest ? '#fbbf24' : '#f8fafc'));
                const stageName = isEn ? (s.en || s.name) : s.name;
                return `
                  <button type="button" class="ro-stage-card-btn ${isSelected ? 'active' : ''}" data-stage-id="${s.id}" style="flex: 0 0 148px; background: ${bgCol}; border: 1px solid ${borderCol}; border-radius: 8px; padding: 8px 10px; cursor: pointer; text-align: left; display: flex; flex-direction: column; gap: 4px; box-shadow: ${shadow}; transition: all 0.15s ease; outline: none; user-select: none;">
                    <div style="font-size: 11.5px; font-weight: 700; color: ${titleCol}; line-height: 1.3; word-break: break-word;">
                      ${stageName}
                    </div>
                    <div style="font-size: 10px; color: ${isSelected ? '#93c5fd' : '#94a3b8'}; display: flex; align-items: center; justify-content: space-between; margin-top: auto;">
                      <span>${isAuto ? '🚀 自動挑戰' : (isFest ? '🏮 活動副本' : '⚔️ 主線地圖')}</span>
                      <span>${isSelected ? '✔ 已選中' : ''}</span>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>

            ${IS_HANS_SERVER ? `
            <div style="margin-top: 10px;">
              <div class="ro-diff-section-title" style="margin-bottom: 6px;">
                <span>📖 ${isEn ? 'Chapter (HANS Server)' : '目標章節 (台版 HANS 專屬)'}</span>
              </div>
              <select class="ro-diff-select-input" id="ro-modal-chapter">
                <option value="0" ${!config.targetChapter ? 'selected' : ''}>📖 ${isEn ? 'Current / Auto' : '維持當前/自動'}</option>
                <option value="1" ${config.targetChapter === 1 ? 'selected' : ''}>📖 ${isEn ? 'Chapter 1' : '第一章'}</option>
                <option value="2" ${config.targetChapter === 2 ? 'selected' : ''}>📖 ${isEn ? 'Chapter 2' : '第二章'}</option>
                <option value="3" ${config.targetChapter === 3 ? 'selected' : ''}>📖 ${isEn ? 'Chapter 3' : '第三章'}</option>
                <option value="4" ${config.targetChapter === 4 ? 'selected' : ''}>📖 ${isEn ? 'Chapter 4' : '第四章'}</option>
                <option value="99" ${config.targetChapter === 99 ? 'selected' : ''}>⚔️ ${isEn ? 'Raid' : '副本'}</option>
              </select>
            </div>
            <div style="margin-top: 10px;">
              <div class="ro-diff-section-title" style="margin-bottom: 6px;">
                <span>🔄 ${isEn ? 'Lap / Cycle (HANS Server)' : '目標周目 (台版 HANS 專屬)'}</span>
              </div>
              <select class="ro-diff-select-input" id="ro-modal-lap">
                <option value="-1" ${config.targetLap === -1 ? 'selected' : ''}>🚀 ${isEn ? 'Auto Highest Unlocked Lap' : '自動挑戰最新已解鎖周目'}</option>
                <option value="0" ${config.targetLap === 0 ? 'selected' : ''}>🔄 ${isEn ? 'Current Lap (Do not change)' : '維持當前 (不主動切換)'}</option>
                <option value="1" ${config.targetLap === 1 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 1' : '一周目'}</option>
                <option value="2" ${config.targetLap === 2 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 2' : '二周目'}</option>
                <option value="3" ${config.targetLap === 3 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 3' : '三周目'}</option>
                <option value="4" ${config.targetLap === 4 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 4' : '四周目'}</option>
                <option value="5" ${config.targetLap === 5 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 5' : '五周目'}</option>
                <option value="6" ${config.targetLap === 6 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 6' : '六周目'}</option>
                <option value="7" ${config.targetLap === 7 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 7' : '七周目'}</option>
                <option value="8" ${config.targetLap === 8 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 8' : '八周目'}</option>
                <option value="9" ${config.targetLap === 9 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 9' : '九周目'}</option>
                <option value="10" ${config.targetLap === 10 ? 'selected' : ''}>🔄 ${isEn ? 'Lap 10' : '十周目'}</option>
              </select>
            </div>
            ` : ''}
          </div>

          <hr style="border: none; border-top: 1px solid rgba(255, 255, 255, 0.08); margin: 0;">

          <!-- 2. 升級方式與開箱策略 -->
          <div>
            <div class="ro-diff-section-title">
              <span>⚡ ${isEn ? 'Level-up Strategy & Bank Schedule' : '升級方式與開箱排程 (Level-up Strategy)'}</span>
            </div>
            <div class="ro-diff-cards-grid" style="grid-template-columns: repeat(2, 1fr);">
              <div class="ro-diff-card ${isInstant ? 'active' : ''}" id="ro-diff-card-instant">
                <div class="ro-diff-card-title">⚡ ${isEn ? 'Instant' : '立即升級'}</div>
                <div class="ro-diff-card-desc">${isEn ? 'Pauses immediately on each level-up & chest.' : '每次升級與寶箱皆即時暫停挑選。'}</div>
              </div>
              <div class="ro-diff-card ${isAccumulateSkill ? 'active' : ''}" id="ro-diff-card-accumulate-skill">
                <div class="ro-diff-card-title">📘 ${isEn ? 'Accumulate Skills' : '技能累積升級'}</div>
                <div class="ro-diff-card-desc">${isEn ? 'Bank level-up cards; open chests immediately.' : '升級選卡先存起來，寶箱維持即時開啟。'}</div>
              </div>
              <div class="ro-diff-card ${isAccumulateChest ? 'active' : ''}" id="ro-diff-card-accumulate-chest">
                <div class="ro-diff-card-title">🎁 ${isEn ? 'Accumulate Chests' : '寶箱累積升級'}</div>
                <div class="ro-diff-card-desc">${isEn ? 'Bank chests; select level-up cards immediately.' : '寶箱先存起來，升級選卡維持即時挑選。'}</div>
              </div>
              <div class="ro-diff-card ${isAccumulateAll ? 'active' : ''}" id="ro-diff-card-accumulate-all">
                <div class="ro-diff-card-title">📦 ${isEn ? 'Accumulate All' : '全部累積升級'}</div>
                <div class="ro-diff-card-desc">${isEn ? 'Bank both level-up cards and chests.' : '升級選卡與寶箱皆存起來，不打斷戰鬥。'}</div>
              </div>
            </div>

            <!-- 累積升級專屬參數 -->
            <div id="ro-diff-bank-options" style="display: ${isAccumulate ? 'block' : 'none'}; margin-top: 10px; background: rgba(30, 41, 59, 0.4); border: 1px solid rgba(255,255,255,0.08); border-radius: 8px; padding: 10px 12px;">
              <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
                <label for="ro-diff-auto-bank" style="cursor: pointer; font-size: 12px; color: #cbd5e1; display: flex; align-items: center; gap: 6px;">
                  <input type="checkbox" id="ro-diff-auto-bank" ${config.autoOpenBank ? 'checked' : ''} style="cursor: pointer; accent-color: #38bdf8;">
                  <span>${isEn ? 'Auto open card selection during combat (Key B)' : '戰鬥中自動開啟批次選卡 (按 B)'}</span>
                </label>
              </div>
              <div style="display: flex; align-items: center; justify-content: space-between; font-size: 12px; color: #94a3b8;">
                <span>⏱️ ${isEn ? 'Open Frequency' : '開啟間隔排程'}</span>
                <select id="ro-modal-bank-trigger" class="ro-diff-select-input" style="width: 170px; padding: 4px 8px; font-size: 11px;">
                  <option value="immediate" ${config.bankTriggerMode === 'immediate' ? 'selected' : ''}>⚡ ${isEn ? 'Immediate (Instant)' : '即時開啟 (累積即開)'}</option>
                  <option value="linear" ${config.bankTriggerMode === 'linear' ? 'selected' : ''}>📈 ${isEn ? 'Linear (15s:0s→5s→10s→20s→60s)' : '線性漸進 (15秒內即開→5s→10s→20s→60s)'}</option>
                  <option value="interval_30" ${config.bankTriggerMode === 'interval_30' ? 'selected' : ''}>⏱️ ${isEn ? 'Every 30 Seconds' : '每 30 秒批次開啟'}</option>
                  <option value="interval_60" ${config.bankTriggerMode === 'interval_60' ? 'selected' : ''}>⏱️ ${isEn ? 'Every 60 Seconds' : '每 60 秒批次開啟'}</option>
                </select>
              </div>
            </div>

            ${!IS_HANS_SERVER ? `
            <!-- 國際版專屬：出發模式 (正常/簡單) 與 進場倍速 (x1/x2/x3) -->
            <div style="margin-top: 10px; background: rgba(30, 41, 59, 0.4); border: 1px solid rgba(56, 189, 248, 0.2); border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px;">
              <div style="display: flex; align-items: center; justify-content: space-between; font-size: 12px;">
                <span style="color: #cbd5e1; font-weight: 600;">🎮 ${isEn ? 'Game Mode' : '關卡模式'}</span>
                <div style="display: flex; gap: 6px;">
                  <button type="button" id="ro-mode-btn-normal" class="ro-h-btn-test" style="padding: 4px 10px; font-size: 11px; cursor: pointer; border-radius: 4px; border: 1px solid ${config.departureMode === 'normal' ? '#38bdf8' : 'rgba(255,255,255,0.15)'}; background: ${config.departureMode === 'normal' ? 'rgba(56, 189, 248, 0.3)' : 'rgba(0,0,0,0.3)'}; color: ${config.departureMode === 'normal' ? '#38bdf8' : '#94a3b8'}; font-weight: 600;">
                    ${isEn ? 'Normal (Standard Loot)' : '正常 (標準戰利品)'}
                  </button>
                  <button type="button" id="ro-mode-btn-easy" class="ro-h-btn-test" style="padding: 4px 10px; font-size: 11px; cursor: pointer; border-radius: 4px; border: 1px solid ${config.departureMode === 'easy' ? '#38bdf8' : 'rgba(255,255,255,0.15)'}; background: ${config.departureMode === 'easy' ? 'rgba(56, 189, 248, 0.3)' : 'rgba(0,0,0,0.3)'}; color: ${config.departureMode === 'easy' ? '#38bdf8' : '#94a3b8'}; font-weight: 600;">
                    ${isEn ? 'Easy (Less Loot)' : '簡單 (戰利品減少)'}
                  </button>
                </div>
              </div>

              <div style="display: flex; align-items: center; justify-content: space-between; font-size: 12px;">
                <span style="color: #cbd5e1; font-weight: 600;">⚡ ${isEn ? 'Departure Speed' : '出發倍速'}</span>
                <div style="display: flex; gap: 6px;">
                  <button type="button" class="ro-diff-speed-btn" data-speed="1" style="padding: 4px 10px; font-size: 11px; cursor: pointer; border-radius: 4px; border: 1px solid ${(config.departureSpeed === 1) ? '#38bdf8' : 'rgba(255,255,255,0.15)'}; background: ${(config.departureSpeed === 1) ? 'rgba(56, 189, 248, 0.3)' : 'rgba(0,0,0,0.3)'}; color: ${(config.departureSpeed === 1) ? '#38bdf8' : '#94a3b8'}; font-weight: 600;">x1</button>
                  <button type="button" class="ro-diff-speed-btn" data-speed="2" style="padding: 4px 10px; font-size: 11px; cursor: pointer; border-radius: 4px; border: 1px solid ${(config.departureSpeed === 2) ? '#38bdf8' : 'rgba(255,255,255,0.15)'}; background: ${(config.departureSpeed === 2) ? 'rgba(56, 189, 248, 0.3)' : 'rgba(0,0,0,0.3)'}; color: ${(config.departureSpeed === 2) ? '#38bdf8' : '#94a3b8'}; font-weight: 600;">x2</button>
                  <button type="button" class="ro-diff-speed-btn" data-speed="3" style="padding: 4px 10px; font-size: 11px; cursor: pointer; border-radius: 4px; border: 1px solid ${(config.departureSpeed === 3 || !config.departureSpeed) ? '#38bdf8' : 'rgba(255,255,255,0.15)'}; background: ${(config.departureSpeed === 3 || !config.departureSpeed) ? 'rgba(56, 189, 248, 0.3)' : 'rgba(0,0,0,0.3)'}; color: ${(config.departureSpeed === 3 || !config.departureSpeed) ? '#38bdf8' : '#94a3b8'}; font-weight: 600;">x3 (推薦)</button>
                </div>
              </div>
            </div>
            ` : `
            <div style="margin-top: 8px; display: flex; align-items: center; gap: 8px; font-size: 12px; color: #94a3b8;">
              <input type="checkbox" id="ro-diff-auto-2x" ${config.auto2xSpeed ? 'checked' : ''} style="cursor: pointer; accent-color: #38bdf8;">
              <label for="ro-diff-auto-2x" style="cursor: pointer; color: #38bdf8; font-weight: 600;">⚡ ${isEn ? 'Auto enable 2x speed in solo runs (HANS)' : '單人遠征進場自動開啟 2 倍速 (台版 HANS 專屬)'}</label>
            </div>
            `}
            ${window[String.fromCharCode(95, 95, 120, 57, 102, 50, 97)]?.r?.(config, isEn) || ''}
          </div>

          <hr style="border: none; border-top: 1px solid rgba(255, 255, 255, 0.08); margin: 0;">

          <!-- 3. 出發關卡難度設定 (國際版 vs 台版) -->
          <div>
            <div class="ro-diff-section-title">
              <span>🎮 ${isEn ? 'Stage Difficulty Sliders' : '出發關卡難度設定 (Difficulty Sliders)'}</span>
              <label style="display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: normal; cursor: pointer;">
                <input type="checkbox" id="ro-diff-enable-custom" ${isCustom ? 'checked' : ''} style="accent-color: #38bdf8; cursor: pointer;">
                <span>${isEn ? 'Enable Custom Difficulty' : '啟用自訂難度'}</span>
              </label>
            </div>

            <div id="ro-diff-sliders-container" style="opacity: ${isCustom ? '1' : '0.5'}; pointer-events: ${isCustom ? 'auto' : 'none'}; transition: opacity 0.2s;">
              <div class="ro-diff-slider-row">
                <span class="ro-diff-slider-label">👾 ${isEn ? 'Enemy Count' : '敵人數量 (Count)'}</span>
                <input type="range" class="ro-diff-slider-input" data-key="count" min="1.0" max="${IS_HANS_SERVER ? '20.0' : '3.5'}" step="0.05" value="${diff.count}">
                <span class="ro-diff-slider-val" id="val-count">${Math.round(diff.count * 100)}%</span>
              </div>

              <div class="ro-diff-slider-row">
                <span class="ro-diff-slider-label">💥 ${isEn ? 'Enemy Damage' : '敵人傷害 (Damage)'}</span>
                <input type="range" class="ro-diff-slider-input" data-key="damage" min="1.0" max="${IS_HANS_SERVER ? '20.0' : '1.75'}" step="0.05" value="${diff.damage}">
                <span class="ro-diff-slider-val" id="val-damage">${Math.round(diff.damage * 100)}%</span>
              </div>

              <div class="ro-diff-slider-row">
                <span class="ro-diff-slider-label">🩸 ${isEn ? 'Enemy HP' : '敵人生命 (HP)'}</span>
                <input type="range" class="ro-diff-slider-input" data-key="hp" min="1.0" max="${IS_HANS_SERVER ? '20.0' : '2.5'}" step="0.05" value="${diff.hp}">
                <span class="ro-diff-slider-val" id="val-hp">${Math.round(diff.hp * 100)}%</span>
              </div>

              <div class="ro-diff-slider-row">
                <span class="ro-diff-slider-label">⚡ ${isEn ? 'Enemy Speed' : '敵人速度 (Speed)'}</span>
                <input type="range" class="ro-diff-slider-input" data-key="speed" min="1.0" max="${IS_HANS_SERVER ? '20.0' : '1.75'}" step="0.05" value="${diff.speed}">
                <span class="ro-diff-slider-val" id="val-speed">${Math.round(diff.speed * 100)}%</span>
              </div>

              <div class="ro-diff-slider-row">
                <span class="ro-diff-slider-label">🎪 ${isEn ? 'Event Count' : '事件數量 (Events)'}</span>
                <input type="range" class="ro-diff-slider-input" data-key="events" min="1.0" max="${IS_HANS_SERVER ? '20.0' : '2.5'}" step="0.05" value="${diff.events}">
                <span class="ro-diff-slider-val" id="val-events">${Math.round(diff.events * 100)}%</span>
              </div>

              ${IS_HANS_SERVER ? `
              <div class="ro-diff-slider-row" style="margin-top:4px; border-top:1px solid rgba(255,255,255,0.08); padding-top:10px;">
                <span class="ro-diff-slider-label" style="color:#fbbf24;">🎯 ${isEn ? 'Stage Level (Grind Lv)' : '刷關等級 (台版 HANS)'}</span>
                <input type="range" class="ro-diff-slider-input ro-diff-tier-input" data-key="tier" min="1" max="20" step="1" value="${tierVal}" style="accent-color:#fbbf24;">
                <span class="ro-diff-slider-val" id="val-tier" style="color:#fbbf24;">Lv ${tierVal}</span>
              </div>
              ` : ''}

              ${!IS_HANS_SERVER ? `
              <!-- 國際版 T3 進階挑戰詞綴 (更強首領、復仇、薩滿圖騰、薩滿施法者) -->
              <div style="margin-top: 12px; padding: 10px 12px; background: rgba(30, 41, 59, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px;">
                <div style="font-size: 11px; font-weight: 600; color: #cbd5e1; margin-bottom: 8px; display: flex; align-items: center; justify-content: space-between;">
                  <span>💀 ${isEn ? 'Advanced Modifiers (T3 Affixes)' : '進階挑戰詞綴 (T3 勾選項)'}</span>
                  <small style="color: #64748b; font-size: 10px;">${isEn ? 'Legendary x2 / Relic Drops' : '需 560 裝備分數 · 傳說 ×2'}</small>
                </div>
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                  <label style="cursor: pointer; font-size: 11px; color: #94a3b8; display: flex; align-items: flex-start; gap: 6px;">
                    <input type="checkbox" class="ro-diff-t3-cb" data-t3="bossUp" ${diff.bossUp ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #38bdf8;">
                    <span><b style="color: #cbd5e1; font-weight: 600;">👑 ${isEn ? 'Stronger Boss' : '更強的首領'}</b><br><small style="color: #64748b; font-size: 9px; line-height: 1.1; display: block; margin-top: 1px;">${isEn ? 'More HP/DMG, new attack' : '更多血量傷害與新招式'}</small></span>
                  </label>
                  <label style="cursor: pointer; font-size: 11px; color: #94a3b8; display: flex; align-items: flex-start; gap: 6px;">
                    <input type="checkbox" class="ro-diff-t3-cb" data-t3="revenge" ${diff.revenge ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #38bdf8;">
                    <span><b style="color: #cbd5e1; font-weight: 600;">💀 ${isEn ? 'Revenge' : '復仇'}</b><br><small style="color: #64748b; font-size: 9px; line-height: 1.1; display: block; margin-top: 1px;">${isEn ? 'Death heals/buffs nearby' : '死亡時治療強化周圍怪物'}</small></span>
                  </label>
                  <label style="cursor: pointer; font-size: 11px; color: #94a3b8; display: flex; align-items: flex-start; gap: 6px;">
                    <input type="checkbox" class="ro-diff-t3-cb" data-t3="totem" ${diff.totem ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #38bdf8;">
                    <span><b style="color: #cbd5e1; font-weight: 600;">🗿 ${isEn ? 'Shaman Totem' : '薩滿圖騰'}</b><br><small style="color: #64748b; font-size: 9px; line-height: 1.1; display: block; margin-top: 1px;">${isEn ? 'Totem buffs mobs every 10s' : '每 10 秒強化所有怪物'}</small></span>
                  </label>
                  <label style="cursor: pointer; font-size: 11px; color: #94a3b8; display: flex; align-items: flex-start; gap: 6px;">
                    <input type="checkbox" class="ro-diff-t3-cb" data-t3="caster" ${diff.caster ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #38bdf8;">
                    <span><b style="color: #cbd5e1; font-weight: 600;">🔮 ${isEn ? 'Shaman Caster' : '薩滿施法者'}</b><br><small style="color: #64748b; font-size: 9px; line-height: 1.1; display: block; margin-top: 1px;">${isEn ? 'Constantly casts on player' : '薩滿不停對玩家施放技能'}</small></span>
                  </label>
                </div>
              </div>
              ` : ''}

              <!-- 快捷難度預設按鈕 -->
              <div class="ro-diff-presets">
                <button type="button" class="ro-diff-preset-btn" data-preset="standard">🛡️ ${isEn ? 'Standard (100% all)' : '預設標準 (全100%)'}</button>
                <button type="button" class="ro-diff-preset-btn" data-preset="farm">🌾 ${IS_HANS_SERVER ? (isEn ? 'Farming (Count 500% Events 500%)' : '農怪專用 (量500%事500%)') : (isEn ? 'Farming (Count 250% Events 200%)' : '農怪專用 (量250%事200%)')}</button>
                <button type="button" class="ro-diff-preset-btn" data-preset="max">🔥 ${IS_HANS_SERVER ? (isEn ? 'Extreme (Max 2000%)' : '極限挑戰 (全滿2000%)') : (isEn ? 'Extreme (Max all)' : '極限挑戰 (全滿)')}</button>
              </div>
            </div>
          </div>

          <hr style="border: none; border-top: 1px solid rgba(255, 255, 255, 0.08); margin: 0;">

          <!-- 4. 官方原生自動輔助功能 (Native Game Automations) -->
          <div>
            <div class="ro-diff-section-title">
              <span>⚙️ ${isEn ? 'Native Game Automations & Display' : '官方原生自動輔助與顯示 (Native Automations)'}</span>
              <small style="color: #64748b; font-size: 11px;">${IS_HANS_SERVER ? (isEn ? 'HANS Server Exclusive' : '台版 HANS 專屬設定') : (isEn ? 'Global Server Exclusive' : '國際版專屬設定')}</small>
            </div>

            <div style="background: rgba(30, 41, 59, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px;">
              ${!IS_HANS_SERVER ? `
              <!-- 🌐 國際版官方原生自動開箱與技能 -->
              <div style="font-size: 11px; color: #94a3b8; margin-bottom: 2px;">
                ${isEn ? 'Auto clicks the official native random select buttons at bottom of picker (#pk-bar):' : '當挑選卡片視窗彈出時，自動點擊底部原生按鈕 (#pk-bar)，遊戲不暫停且原生隨機挑選：'}
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                <label style="cursor: pointer; font-size: 11px; color: #cbd5e1; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-native-skill" ${config.nativeAutoSkill ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #38bdf8;">
                  <span><b style="color: #38bdf8;">⚡ ${isEn ? 'Auto Skills (Native)' : '自動技能 (官方原生)'}</b><br><small style="color: #64748b; font-size: 10px;">${isEn ? 'Triggers native [Auto Skill] button' : '點擊底部原生「自動技能」按鈕'}</small></span>
                </label>
                <label style="cursor: pointer; font-size: 11px; color: #cbd5e1; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-native-chest" ${config.nativeAutoChest ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #38bdf8;">
                  <span><b style="color: #38bdf8;">📦 ${isEn ? 'Auto Chest (Native)' : '自動寶箱 (官方原生)'}</b><br><small style="color: #64748b; font-size: 10px;">${isEn ? 'Triggers native [Auto Chest] button' : '點擊底部原生「自動寶箱」按鈕'}</small></span>
                </label>
              </div>
              ` : `
              <!-- 🇹🇼 台版官方原生開關與 ESC 設定 -->
              <div style="font-size: 11px; color: #94a3b8; margin-bottom: 2px;">
                ${isEn ? 'Automatically synchronizes native in-game settings and pause toggles:' : '戰鬥中自動同步台版原生選卡橫條 (#fp-bar) 與暫停面板各項設定：'}
              </div>
              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                <label style="cursor: pointer; font-size: 11px; color: #cbd5e1; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-hans-auto" ${config.hansAutoPick ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #38bdf8;">
                  <span><b style="color: #38bdf8;">🃏 ${isEn ? 'Auto Pick Cards' : '我很強，自動選'}</b><br><small style="color: #64748b; font-size: 10px;">${isEn ? 'Native auto card picking' : '同步原生 #fp-auto 自動選卡'}</small></span>
                </label>
                <label style="cursor: pointer; font-size: 11px; color: #cbd5e1; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-hans-fast" ${config.hansFastFlip ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #38bdf8;">
                  <span><b style="color: #38bdf8;">⚡ ${isEn ? 'Disable Flip Anim' : '翻牌特效關閉'}</b><br><small style="color: #64748b; font-size: 10px;">${isEn ? 'Skips card flip animation' : '同步原生 #fp-fast 翻牌無延遲'}</small></span>
                </label>
                <label style="cursor: pointer; font-size: 11px; color: #cbd5e1; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-hans-save-cards" ${config.hansSaveCards ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #38bdf8;">
                  <span><b style="color: #cbd5e1;">💾 ${isEn ? 'Save Level Cards' : '保存升級選卡'}</b><br><small style="color: #64748b; font-size: 10px;">${isEn ? 'Pause panel: #sv-check' : '暫停選單：保持升級選卡儲存'}</small></span>
                </label>
                <label style="cursor: pointer; font-size: 11px; color: #cbd5e1; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-hans-save-chests" ${config.hansSaveChests ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #38bdf8;">
                  <span><b style="color: #cbd5e1;">📦 ${isEn ? 'Save Chests' : '保存寶箱'}</b><br><small style="color: #64748b; font-size: 10px;">${isEn ? 'Pause panel: #sv-check-ch' : '暫停選單：保持寶箱儲存'}</small></span>
                </label>
                <label style="cursor: pointer; font-size: 11px; color: #cbd5e1; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-hans-compact" ${config.hansCompactDrop ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #38bdf8;">
                  <span><b style="color: #cbd5e1;">✨ ${isEn ? 'Compact Drops UI' : '精簡掉落顯示'}</b><br><small style="color: #64748b; font-size: 10px;">${isEn ? 'Loot UI: #lu-p-compact' : '精簡畫面掉落提示訊息'}</small></span>
                </label>
                <label style="cursor: pointer; font-size: 11px; color: #cbd5e1; display: flex; align-items: flex-start; gap: 6px;">
                  <input type="checkbox" id="ro-diff-hans-hide" ${config.hansHideGround ? 'checked' : ''} style="cursor: pointer; margin-top: 2px; accent-color: #38bdf8;">
                  <span><b style="color: #cbd5e1;">🌿 ${isEn ? 'Hide Ground Drops' : '隱藏地上掉落物'}</b><br><small style="color: #64748b; font-size: 10px;">${isEn ? 'Loot UI: #lu-p-hide' : '隱藏地上雜物大幅提升 FPS'}</small></span>
                </label>
              </div>
              `}
            </div>
          </div>
        </div>

        <div class="ro-diff-footer">
          <button class="ro-diff-btn-save" id="ro-diff-save-btn">💾 ${isEn ? 'Save & Close' : '儲存並關閉'}</button>
        </div>
      </div>
    `;

    // 關卡卡片點擊切換事件監聽
    function bindModalStageCardEvents() {
      modal.querySelectorAll('.ro-stage-card-btn').forEach(cardBtn => {
        cardBtn.onclick = () => {
          const stageId = cardBtn.dataset.stageId;
          if (!stageId) return;
          config.targetStage = stageId;
          if (config.targetStage === 'louyang') {
            config.autoFestival = !IS_HANS_SERVER;
          } else {
            config.autoFestival = false;
          }
          saveConfig();
          updateStageSummaryTextView();

          // 即時刷新所有關卡卡片外觀
          modal.querySelectorAll('.ro-stage-card-btn').forEach(btn => {
            const isTarget = btn.dataset.stageId === stageId;
            const isAuto = btn.dataset.stageId === 'auto';
            const isFest = btn.dataset.stageId === 'louyang';
            btn.style.borderColor = isTarget ? '#38bdf8' : 'rgba(255, 255, 255, 0.12)';
            btn.style.background = isTarget ? 'rgba(56, 189, 248, 0.22)' : 'rgba(30, 41, 59, 0.6)';
            btn.style.boxShadow = isTarget ? '0 0 10px rgba(56, 189, 248, 0.35)' : 'none';
            const nameEl = btn.querySelector('div:first-child');
            if (nameEl) {
              nameEl.style.color = isTarget ? '#38bdf8' : (isAuto ? '#34d399' : (isFest ? '#fbbf24' : '#f8fafc'));
            }
            const statusEl = btn.querySelector('div:last-child span:last-child');
            if (statusEl) {
              statusEl.textContent = isTarget ? '✔ 已選中' : '';
            }
          });
        };
      });
    }
    bindModalStageCardEvents();

    function refreshModalStageCardsFromDom() {
      const container = document.getElementById('ro-modal-stage-cards');
      if (!container) return;
      const liveCards = Array.from(document.querySelectorAll('#stg-list .stg-card'));
      let list = [];
      if (liveCards.length > 0) {
        list.push({ id: 'auto', name: isEn ? 'Auto Stage (Highest)' : '🚀 自動選擇最新關卡', isAuto: true });
        liveCards.forEach(c => {
          const idx = parseInt(c.dataset.i, 10);
          const rawTitle = (c.querySelector('.stg-card-info b')?.childNodes?.[0]?.textContent || c.querySelector('.stg-card-info b')?.textContent || '').trim();
          const cfgMatch = STAGES_CONFIG.find(s => s.index === idx);
          const id = cfgMatch ? cfgMatch.id : (rawTitle || `idx_${idx}`);
          const locked = c.classList.contains('locked') || c.classList.contains('soon');
          list.push({ id, name: rawTitle || (cfgMatch ? cfgMatch.name : `Stage ${idx}`), locked });
        });
      } else {
        list = STAGES_CONFIG
          .filter(s => !IS_HANS_SERVER || !config.targetChapter || s.id === 'auto' || s.chapter === config.targetChapter)
          .map(s => ({ id: s.id, name: isEn ? (s.en || s.name) : s.name, isAuto: s.id === 'auto', locked: false }));
      }

      container.innerHTML = list.map(s => {
        const isSelected = config.targetStage === s.id;
        const borderCol = isSelected ? '#38bdf8' : 'rgba(255, 255, 255, 0.12)';
        const bgCol = isSelected ? 'rgba(56, 189, 248, 0.22)' : 'rgba(30, 41, 59, 0.6)';
        const shadow = isSelected ? '0 0 10px rgba(56, 189, 248, 0.35)' : 'none';
        const titleCol = isSelected ? '#38bdf8' : (s.isAuto ? '#34d399' : (s.locked ? '#64748b' : '#f8fafc'));
        return `
          <button type="button" class="ro-stage-card-btn ${isSelected ? 'active' : ''}" data-stage-id="${s.id}" style="flex: 0 0 148px; background: ${bgCol}; border: 1px solid ${borderCol}; border-radius: 8px; padding: 8px 10px; cursor: pointer; text-align: left; display: flex; flex-direction: column; gap: 4px; box-shadow: ${shadow}; transition: all 0.15s ease; outline: none; user-select: none;">
            <div style="font-size: 11.5px; font-weight: 700; color: ${titleCol}; line-height: 1.3; word-break: break-word;">
              ${s.name}
            </div>
            <div style="font-size: 10px; color: ${isSelected ? '#93c5fd' : '#94a3b8'}; display: flex; align-items: center; justify-content: space-between; margin-top: auto;">
              <span>${s.isAuto ? '🚀 自動挑戰' : (s.locked ? '🔒 未解鎖' : '⚔️ 主線地圖')}</span>
              <span>${isSelected ? '✔ 已選中' : ''}</span>
            </div>
          </button>
        `;
      }).join('');
      bindModalStageCardEvents();
    }

    const lapSelModal = document.getElementById('ro-modal-lap');
    if (lapSelModal) {
      const lapTabs = document.querySelectorAll('#lap-tabs button[data-laptab]');
      if (lapTabs.length > 0) {
        lapTabs.forEach(tab => {
          const lNum = tab.dataset.laptab;
          if (lNum && !lapSelModal.querySelector(`option[value="${lNum}"]`)) {
            const opt = document.createElement('option');
            opt.value = lNum;
            opt.textContent = `🔄 ${tab.textContent.replace('🔒', '').trim()}`;
            lapSelModal.appendChild(opt);
          }
        });
        lapSelModal.value = String(config.targetLap !== undefined ? config.targetLap : -1);
      }
      lapSelModal.onchange = () => {
        config.targetLap = parseInt(lapSelModal.value, 10) || 0;
      };
    }

    const chSelModal = document.getElementById('ro-modal-chapter');
    if (chSelModal) {
      chSelModal.value = String(config.targetChapter || 0);
      chSelModal.onchange = () => {
        config.targetChapter = parseInt(chSelModal.value, 10) || 0;
        if (config.targetChapter > 0) {
          const chTab = document.querySelector(`#ch-tabs button[data-chtab="${config.targetChapter}"]`);
          if (chTab && !chTab.disabled && !chTab.textContent.includes('🔒')) {
            chTab.click();
            setTimeout(refreshModalStageCardsFromDom, 120);
          } else {
            refreshModalStageCardsFromDom();
          }
        } else {
          refreshModalStageCardsFromDom();
        }
        saveConfig();
      };
    }

    // 升級方式與開箱事件
    const cardInstant = document.getElementById('ro-diff-card-instant');
    const cardAccumSkill = document.getElementById('ro-diff-card-accumulate-skill');
    const cardAccumChest = document.getElementById('ro-diff-card-accumulate-chest');
    const cardAccumAll = document.getElementById('ro-diff-card-accumulate-all');
    const bankOptionsDiv = document.getElementById('ro-diff-bank-options');
    const autoBankCb = document.getElementById('ro-diff-auto-bank');
    const bankTriggerSelModal = document.getElementById('ro-modal-bank-trigger');
    const customCb = document.getElementById('ro-diff-enable-custom');
    const slidersContainer = document.getElementById('ro-diff-sliders-container');

    const levelUpCards = [
      { el: cardInstant, mode: 'instant', showBank: false },
      { el: cardAccumSkill, mode: 'accumulate_skill', showBank: true },
      { el: cardAccumChest, mode: 'accumulate_chest', showBank: true },
      { el: cardAccumAll, mode: 'accumulate_all', showBank: true }
    ];
    levelUpCards.forEach(({ el, mode, showBank }) => {
      if (!el) return;
      el.onclick = () => {
        config.levelUpMode = mode;
        levelUpCards.forEach(c => c.el?.classList.toggle('active', c.el === el));
        if (bankOptionsDiv) bankOptionsDiv.style.display = showBank ? 'block' : 'none';
      };
    });

    if (autoBankCb) {
      autoBankCb.onchange = () => {
        config.autoOpenBank = autoBankCb.checked;
      };
    }

    if (bankTriggerSelModal) {
      bankTriggerSelModal.onchange = () => {
        config.bankTriggerMode = bankTriggerSelModal.value;
      };
    }

    const auto2xCb = document.getElementById('ro-diff-auto-2x');
    if (auto2xCb) {
      auto2xCb.onchange = () => {
        config.auto2xSpeed = auto2xCb.checked;
      };
    }

    window[String.fromCharCode(95, 95, 120, 57, 102, 50, 97)]?.b?.(config, saveConfig);

    const btnNormal = document.getElementById('ro-mode-btn-normal');
    const btnEasy = document.getElementById('ro-mode-btn-easy');
    if (btnNormal && btnEasy) {
      btnNormal.onclick = () => {
        config.departureMode = 'normal';
        btnNormal.style.borderColor = '#38bdf8';
        btnNormal.style.background = 'rgba(56, 189, 248, 0.3)';
        btnNormal.style.color = '#38bdf8';
        btnEasy.style.borderColor = 'rgba(255,255,255,0.15)';
        btnEasy.style.background = 'rgba(0,0,0,0.3)';
        btnEasy.style.color = '#94a3b8';
      };
      btnEasy.onclick = () => {
        config.departureMode = 'easy';
        btnEasy.style.borderColor = '#38bdf8';
        btnEasy.style.background = 'rgba(56, 189, 248, 0.3)';
        btnEasy.style.color = '#38bdf8';
        btnNormal.style.borderColor = 'rgba(255,255,255,0.15)';
        btnNormal.style.background = 'rgba(0,0,0,0.3)';
        btnNormal.style.color = '#94a3b8';
      };
    }

    modal.querySelectorAll('.ro-diff-speed-btn').forEach(btn => {
      btn.onclick = () => {
        const spd = parseInt(btn.dataset.speed, 10) || 3;
        config.departureSpeed = spd;
        modal.querySelectorAll('.ro-diff-speed-btn').forEach(b => {
          const isTarget = parseInt(b.dataset.speed, 10) === spd;
          b.style.borderColor = isTarget ? '#38bdf8' : 'rgba(255,255,255,0.15)';
          b.style.background = isTarget ? 'rgba(56, 189, 248, 0.3)' : 'rgba(0,0,0,0.3)';
          b.style.color = isTarget ? '#38bdf8' : '#94a3b8';
        });
      };
    });

    if (customCb) {
      customCb.onchange = () => {
        config.customDiffEnabled = customCb.checked;
        slidersContainer.style.opacity = customCb.checked ? '1' : '0.5';
        slidersContainer.style.pointerEvents = customCb.checked ? 'auto' : 'none';
      };
    }

    // 國際版 T3 進階挑戰詞綴監聽
    modal.querySelectorAll('.ro-diff-t3-cb').forEach(cb => {
      cb.onchange = () => {
        const key = cb.dataset.t3;
        if (key && config.difficulty) {
          config.difficulty[key] = cb.checked;
        }
      };
    });

    // 滑桿事件監聽
    modal.querySelectorAll('.ro-diff-slider-input').forEach(slider => {
      const key = slider.dataset.key;
      const valEl = document.getElementById(`val-${key}`);
      slider.oninput = () => {
        const numVal = parseFloat(slider.value);
        if (key === 'tier') {
          config.difficulty[key] = Math.round(numVal);
          if (valEl) valEl.textContent = `Lv ${Math.round(numVal)}`;
        } else {
          config.difficulty[key] = numVal;
          if (valEl) valEl.textContent = `${Math.round(numVal * 100)}%`;
        }
      };
    });

    // 預設按鈕事件
    modal.querySelectorAll('.ro-diff-preset-btn').forEach(btn => {
      btn.onclick = () => {
        const preset = btn.dataset.preset;
        const currentTier = config.difficulty.tier || 1;
        const preservedT3 = {
          bossUp: !!config.difficulty.bossUp,
          revenge: !!config.difficulty.revenge,
          totem: !!config.difficulty.totem,
          caster: !!config.difficulty.caster
        };
        if (preset === 'standard') {
          config.difficulty = Object.assign({ count: 1.0, damage: 1.0, hp: 1.0, speed: 1.0, events: 1.0, tier: currentTier }, preservedT3);
        } else if (preset === 'farm') {
          if (IS_HANS_SERVER) {
            config.difficulty = Object.assign({ count: 5.0, damage: 1.0, hp: 1.0, speed: 1.0, events: 5.0, tier: currentTier }, preservedT3);
          } else {
            config.difficulty = Object.assign({ count: 2.5, damage: 1.0, hp: 1.0, speed: 1.0, events: 2.0, tier: currentTier }, preservedT3);
          }
        } else if (preset === 'max') {
          if (IS_HANS_SERVER) {
            config.difficulty = Object.assign({ count: 20.0, damage: 20.0, hp: 20.0, speed: 20.0, events: 20.0, tier: currentTier }, preservedT3);
          } else {
            config.difficulty = Object.assign({ count: 3.5, damage: 1.75, hp: 2.5, speed: 1.75, events: 2.5, tier: currentTier }, preservedT3);
          }
        }
        modal.querySelectorAll('.ro-diff-slider-input').forEach(slider => {
          const key = slider.dataset.key;
          slider.value = config.difficulty[key];
          const valEl = document.getElementById(`val-${key}`);
          if (key === 'tier') {
            if (valEl) valEl.textContent = `Lv ${Math.round(config.difficulty[key])}`;
          } else {
            if (valEl) valEl.textContent = `${Math.round(config.difficulty[key] * 100)}%`;
          }
        });
      };
    });

    // 官方原生自動控制項事件監聽
    const nativeSkillCb = document.getElementById('ro-diff-native-skill');
    if (nativeSkillCb) {
      nativeSkillCb.onchange = () => { config.nativeAutoSkill = nativeSkillCb.checked; saveConfig(); };
    }
    const nativeChestCb = document.getElementById('ro-diff-native-chest');
    if (nativeChestCb) {
      nativeChestCb.onchange = () => { config.nativeAutoChest = nativeChestCb.checked; saveConfig(); };
    }
    const hansAutoCb = document.getElementById('ro-diff-hans-auto');
    if (hansAutoCb) {
      hansAutoCb.onchange = () => { config.hansAutoPick = hansAutoCb.checked; saveConfig(); syncNativeGameOptions(); };
    }
    const hansFastCb = document.getElementById('ro-diff-hans-fast');
    if (hansFastCb) {
      hansFastCb.onchange = () => { config.hansFastFlip = hansFastCb.checked; saveConfig(); syncNativeGameOptions(); };
    }
    const hansSaveCardsCb = document.getElementById('ro-diff-hans-save-cards');
    if (hansSaveCardsCb) {
      hansSaveCardsCb.onchange = () => { config.hansSaveCards = hansSaveCardsCb.checked; saveConfig(); syncNativeGameOptions(); };
    }
    const hansSaveChestsCb = document.getElementById('ro-diff-hans-save-chests');
    if (hansSaveChestsCb) {
      hansSaveChestsCb.onchange = () => { config.hansSaveChests = hansSaveChestsCb.checked; saveConfig(); syncNativeGameOptions(); };
    }
    const hansCompactCb = document.getElementById('ro-diff-hans-compact');
    if (hansCompactCb) {
      hansCompactCb.onchange = () => { config.hansCompactDrop = hansCompactCb.checked; saveConfig(); syncNativeGameOptions(); };
    }
    const hansHideCb = document.getElementById('ro-diff-hans-hide');
    if (hansHideCb) {
      hansHideCb.onchange = () => { config.hansHideGround = hansHideCb.checked; saveConfig(); syncNativeGameOptions(); };
    }

    // 關閉與儲存按鈕事件
    const closeX = document.getElementById('ro-diff-close-x');
    const saveBtn = document.getElementById('ro-diff-save-btn');
    if (closeX) closeX.onclick = closeDifficultyModal;
    if (saveBtn) {
      saveBtn.onclick = () => {
        closeDifficultyModal();
        showToast(isEn ? '💾 Stage & Difficulty Saved' : '💾 已儲存關卡與難度配置', 1500);
      };
    }
  }

  // ==========================================
  // 8.3 技能與道具選擇歷史紀錄彈窗 (Pick History Modal)
  // ==========================================
  function openHistoryModal() {
    let modal = document.getElementById('ro-helper-history-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'ro-helper-history-modal';
      // 🛡️ 阻斷點擊冒泡，防止外部遊戲畫面或全局監聽器搶走焦點造成下拉或彈窗縮回
      modal.addEventListener('mousedown', (e) => e.stopPropagation());
      modal.addEventListener('pointerdown', (e) => e.stopPropagation());
      document.body.appendChild(modal);
    }
    renderHistoryModalContent(true);
    modal.style.display = 'flex';
  }

  function closeHistoryModal() {
    const modal = document.getElementById('ro-helper-history-modal');
    if (modal) {
      modal.style.display = 'none';
    }
  }

  function clearPickHistory() {
    if (confirm('確定要清空所有選卡與道具選擇歷史紀錄嗎？清空後將無法還原。')) {
      pickHistory = [];
      savePickHistory();
      renderHistoryModalContent(true);
    }
  }

  function renderHistoryModalContent(forceFullRebuild = false) {
    const modal = document.getElementById('ro-helper-history-modal');
    if (!modal) return;

    const listContainer = document.getElementById('ro-hist-list-container');
    const canPartialUpdate = !forceFullRebuild && listContainer && modal.querySelector('.ro-hist-modal-box');

    const rarityColors = {
      0: '#94a3b8',
      1: '#4ade80',
      2: '#38bdf8',
      3: '#c084fc',
      4: '#f59e0b'
    };

    let historyHtml = '';
    if (pickHistory.length === 0) {
      historyHtml = `
        <div style="text-align: center; padding: 45px 15px; color: #64748b;">
          <div style="font-size: 34px; margin-bottom: 10px;">📭</div>
          <div style="font-size: 14px; font-weight: 600; color: #94a3b8; margin-bottom: 6px;">目前尚無技能或道具選擇紀錄</div>
          <div style="font-size: 11px; color: #64748b; line-height: 1.6;">進入關卡戰鬥升級或開啟寶箱後，將在此自動完整記錄每次三選一（或四選一）的詳細候選清單與最終決策！</div>
        </div>
      `;
    } else {
      historyHtml = pickHistory.map((item, idx) => {
        const chosenColor = rarityColors[item.chosenRarity] || '#38bdf8';
        const actionsHtml = item.actionsTaken && item.actionsTaken.length ? `
          <div class="ro-hist-actions">
            ${item.actionsTaken.map(act => `<span class="ro-hist-act-tag">${act}</span>`).join('')}
          </div>
        ` : '';

        const cardsGridHtml = (item.candidates || []).map((cand, cIdx) => {
          const candColor = rarityColors[cand.rarity] || '#94a3b8';
          const isChosen = cand.isChosen;
          return `
            <div class="ro-hist-cand-card ${isChosen ? 'chosen' : ''}">
              ${isChosen ? '<div class="ro-hist-chosen-badge">✔ 已選擇</div>' : ''}
              <div class="ro-hist-cand-header">
                <span class="ro-hist-cand-idx">#${cIdx + 1}</span>
                <span class="ro-hist-cand-rarity" style="color: ${candColor};">${cand.rarityName}</span>
              </div>
              <div class="ro-hist-cand-name" style="color: ${isChosen ? '#34d399' : '#f1f5f9'};">
                ${cand.name}
              </div>
              ${cand.sub ? `<div class="ro-hist-cand-sub" title="${cand.sub}">${cand.sub}</div>` : ''}
              ${cand.desc ? `<div class="ro-hist-cand-desc" title="${cand.desc}">${cand.desc}</div>` : ''}
              ${cand.isColdClone ? `<div class="ro-hist-cand-clone">❄️ 原: ${cand.originalSkill}</div>` : ''}
            </div>
          `;
        }).join('');

        return `
          <div class="ro-hist-item">
            <div class="ro-hist-item-header">
              <div class="ro-hist-item-meta">
                <span class="ro-hist-type-badge ro-hist-type-${item.type || 'skill'}" style="${item.type === 'deity' ? 'background: rgba(245, 158, 11, 0.25); color: #fbbf24; border: 1px solid rgba(245, 158, 11, 0.45);' : (item.type === 'chest' ? 'background: rgba(168, 85, 247, 0.25); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.45);' : '')}">${item.typeName || '⭐ 升級技能'}</span>
                <span class="ro-hist-time">${item.timeStr || ''}</span>
                <span class="ro-hist-count">${item.totalCandidates || (item.candidates ? item.candidates.length : 0)} 項候選</span>
              </div>
              <div class="ro-hist-chosen-summary">
                <div style="display: flex; align-items: center; gap: 6px; flex-wrap: wrap;">
                  👉 選擇：<b style="color: ${chosenColor};">${item.chosenName}</b>
                  <span class="ro-hist-rarity-pill" style="color: ${chosenColor}; border-color: ${chosenColor}50;">${item.chosenRarityName}</span>
                  ${item.chosenIsClone ? `<span class="ro-hist-clone-pill">❄️ 克隆: ${item.chosenOriginalSkill}</span>` : ''}
                </div>
                ${item.chosenDesc ? `<div class="ro-hist-chosen-desc" title="${item.chosenDesc}">✦ ${item.chosenDesc}</div>` : ''}
              </div>
            </div>
            ${actionsHtml}
            <div class="ro-hist-cards-grid">
              ${cardsGridHtml}
            </div>
          </div>
        `;
      }).join('');
    }

    if (canPartialUpdate) {
      // 🎯 智慧滾動位置保持 (Smart Scroll Anchor)
      // 若使用者正在滾動查看歷史 (scrollTop > 20)，新紀錄加入頂端時自動計算高度差並精確補償，絕不跳回頂端！
      const prevScrollTop = listContainer.scrollTop;
      const prevScrollHeight = listContainer.scrollHeight;

      listContainer.innerHTML = historyHtml;

      const footerNote = modal.querySelector('.ro-hist-footer-note');
      if (footerNote) {
        footerNote.textContent = `共 ${pickHistory.length} 筆紀錄（最多保存最近 50 筆）`;
      }

      if (prevScrollTop > 20) {
        const heightDiff = listContainer.scrollHeight - prevScrollHeight;
        listContainer.scrollTop = prevScrollTop + (heightDiff > 0 ? heightDiff : 0);
      } else {
        listContainer.scrollTop = 0;
      }
      return;
    }

    modal.innerHTML = `
      <style>
        #ro-helper-history-modal {
          position: fixed;
          top: 0; left: 0; right: 0; bottom: 0;
          z-index: 999999999;
          background: rgba(0, 0, 0, 0.78);
          backdrop-filter: blur(6px);
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Microsoft JhengHei", sans-serif;
          user-select: none;
        }
        .ro-hist-modal-box {
          background: #0f172a;
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 14px;
          width: 680px;
          max-width: 96vw;
          max-height: 85vh;
          display: flex;
          flex-direction: column;
          box-shadow: 0 20px 40px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(16, 185, 129, 0.35);
          overflow: hidden;
          color: #f8fafc;
        }
        .ro-hist-modal-header {
          padding: 12px 18px;
          background: linear-gradient(135deg, #1e293b, #0f172a);
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .ro-hist-modal-header h3 {
          margin: 0;
          font-size: 15px;
          color: #34d399;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .ro-hist-btn-clear {
          background: rgba(239, 68, 68, 0.15);
          border: 1px solid rgba(239, 68, 68, 0.35);
          color: #f87171;
          padding: 3px 9px;
          border-radius: 4px;
          font-size: 11px;
          cursor: pointer;
          transition: background 0.15s;
        }
        .ro-hist-btn-clear:hover {
          background: rgba(239, 68, 68, 0.3);
        }
        .ro-hist-close-btn {
          background: transparent;
          border: none;
          color: #94a3b8;
          font-size: 18px;
          cursor: pointer;
          line-height: 1;
          padding: 2px 6px;
          border-radius: 4px;
        }
        .ro-hist-close-btn:hover {
          color: white;
          background: rgba(255, 255, 255, 0.1);
        }
        .ro-hist-modal-sub {
          padding: 8px 18px;
          background: rgba(0, 0, 0, 0.35);
          font-size: 11px;
          color: #94a3b8;
          line-height: 1.5;
          border-bottom: 1px solid rgba(255, 255, 255, 0.06);
        }
        .ro-hist-modal-body {
          padding: 14px 18px;
          overflow-y: auto;
          display: flex;
          flex-direction: column;
          gap: 12px;
          flex: 1;
        }
        .ro-hist-item {
          background: rgba(30, 41, 59, 0.55);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 10px;
          padding: 10px 12px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .ro-hist-item-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 6px;
        }
        .ro-hist-item-meta {
          display: flex;
          align-items: center;
          gap: 6px;
          font-size: 11px;
        }
        .ro-hist-type-badge {
          display: inline-block;
          padding: 1px 6px;
          border-radius: 4px;
          font-size: 10px;
          font-weight: 600;
          background: rgba(56, 189, 248, 0.2);
          color: #38bdf8;
          border: 1px solid rgba(56, 189, 248, 0.3);
        }
        .ro-hist-type-chest {
          background: rgba(245, 158, 11, 0.2);
          color: #fbbf24;
          border-color: rgba(245, 158, 11, 0.3);
        }
        .ro-hist-type-story {
          background: rgba(168, 85, 247, 0.2);
          color: #c084fc;
          border-color: rgba(168, 85, 247, 0.3);
        }
        .ro-hist-time {
          color: #64748b;
        }
        .ro-hist-count {
          color: #94a3b8;
          background: rgba(255, 255, 255, 0.06);
          padding: 1px 5px;
          border-radius: 3px;
        }
        .ro-hist-chosen-summary {
          font-size: 12px;
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          gap: 2px;
        }
        .ro-hist-chosen-desc {
          font-size: 11px;
          color: #94a3b8;
          line-height: 1.35;
          word-break: break-word;
        }
        .ro-hist-cand-desc {
          font-size: 10px;
          color: #cbd5e1;
          background: rgba(15, 23, 42, 0.45);
          padding: 2px 5px;
          border-radius: 4px;
          margin-top: 3px;
          line-height: 1.35;
          word-break: break-word;
          max-height: 48px;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ro-hist-rarity-pill {
          font-size: 10px;
          padding: 1px 5px;
          border-radius: 3px;
          border: 1px solid;
        }
        .ro-hist-clone-pill {
          font-size: 10px;
          padding: 1px 5px;
          border-radius: 3px;
          background: rgba(56, 189, 248, 0.15);
          color: #38bdf8;
        }
        .ro-hist-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 5px;
          background: rgba(0, 0, 0, 0.25);
          padding: 4px 8px;
          border-radius: 6px;
        }
        .ro-hist-act-tag {
          font-size: 10px;
          color: #cbd5e1;
        }
        .ro-hist-cards-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
          gap: 8px;
        }
        .ro-hist-cand-card {
          position: relative;
          background: rgba(15, 23, 42, 0.65);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 8px;
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 3px;
          transition: all 0.2s ease;
        }
        .ro-hist-cand-card.chosen {
          border: 2px solid #10b981;
          background: rgba(16, 185, 129, 0.14);
          box-shadow: 0 0 10px rgba(16, 185, 129, 0.25);
        }
        .ro-hist-chosen-badge {
          position: absolute;
          top: -7px;
          right: 6px;
          background: #10b981;
          color: white;
          font-size: 9px;
          font-weight: bold;
          padding: 1px 5px;
          border-radius: 3px;
          box-shadow: 0 2px 4px rgba(0,0,0,0.5);
        }
        .ro-hist-cand-header {
          display: flex;
          justify-content: space-between;
          font-size: 10px;
        }
        .ro-hist-cand-idx {
          color: #64748b;
          font-weight: 600;
        }
        .ro-hist-cand-name {
          font-size: 12px;
          font-weight: 600;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ro-hist-cand-sub {
          font-size: 10px;
          color: #94a3b8;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ro-hist-cand-clone {
          font-size: 9px;
          color: #38bdf8;
        }
        .ro-hist-modal-footer {
          padding: 10px 18px;
          background: linear-gradient(135deg, #1e293b, #0f172a);
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }
        .ro-hist-footer-note {
          font-size: 11px;
          color: #64748b;
        }
        .ro-hist-btn-done {
          background: #10b981;
          border: none;
          color: white;
          border-radius: 6px;
          padding: 6px 16px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: background 0.15s;
        }
        .ro-hist-btn-done:hover {
          background: #059669;
        }
      </style>
      <div class="ro-hist-modal-box">
        <div class="ro-hist-modal-header">
          <h3><span>📜</span> 技能與道具選擇歷史紀錄</h3>
          <div style="display: flex; gap: 8px; align-items: center;">
            <button class="ro-hist-btn-clear" id="ro-hist-clear-btn" title="清空所有選卡紀錄">🗑️ 清空紀錄</button>
            <button class="ro-hist-close-btn" id="ro-hist-close-x">✕</button>
          </div>
        </div>
        <div class="ro-hist-modal-sub">
          顯示每次升級或開寶箱時，畫面上出現的所有候選項目，以及最終選擇的技能或道具。
        </div>
        <div class="ro-hist-modal-body" id="ro-hist-list-container">
          ${historyHtml}
        </div>
        <div class="ro-hist-modal-footer">
          <span class="ro-hist-footer-note">共 ${pickHistory.length} 筆紀錄（最多保存最近 50 筆）</span>
          <button class="ro-hist-btn-done" id="ro-hist-save-btn">關閉</button>
        </div>
      </div>
    `;

    document.getElementById('ro-hist-close-x').onclick = closeHistoryModal;
    document.getElementById('ro-hist-save-btn').onclick = closeHistoryModal;
    document.getElementById('ro-hist-clear-btn').onclick = clearPickHistory;
  }

  /**
   * 渲染浮動面板內的好友組隊勾選清單
   */
  function renderFriendsListUI() {
    const listContainer = document.getElementById('ro-h-friends-list');
    if (!listContainer) return;

    // 從遊戲 #fr-body 讀取目前在線/離線的所有好友
    const gameFriends = getGameFriendsList();
    // 合併目前已儲存的好友名單 (防止離線好友消失)
    const allFriendNames = Array.from(new Set([
      ...(config.partyInviteFriends || []),
      ...gameFriends.map(f => f.name)
    ]));

    if (allFriendNames.length === 0) {
      listContainer.innerHTML = '<div style="color: #94a3b8; font-size: 11px; text-align: center; padding: 6px;">尚未讀取到好友，請點擊「🔄 刷新好友」或「手動新增」</div>';
      return;
    }

    let html = '';
    for (const name of allFriendNames) {
      const gf = gameFriends.find(f => f.name.toLowerCase() === name.toLowerCase());
      const isChecked = (config.partyInviteFriends || []).some(n => n.toLowerCase() === name.toLowerCase());
      const statusText = gf ? gf.where : '離線/未快取';
      const statusColor = (gf && gf.isOn) ? '#4ade80' : '#94a3b8';

      html += `
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 2px 4px; border-bottom: 1px solid rgba(255,255,255,0.05);">
          <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; flex: 1; overflow: hidden; margin: 0;">
            <input type="checkbox" class="ro-h-friend-cb" data-friend="${name}" ${isChecked ? 'checked' : ''} style="cursor: pointer;">
            <span style="color: ${isChecked ? '#38bdf8' : '#e2e8f0'}; font-weight: ${isChecked ? '600' : 'normal'}; white-space: nowrap; text-overflow: ellipsis; overflow: hidden;">${name}</span>
            <small style="color: ${statusColor}; font-size: 10px;">(${statusText})</small>
          </label>
          <button type="button" class="ro-h-del-friend" data-friend="${name}" title="從名單移除" style="background: none; border: none; color: #ef4444; cursor: pointer; font-size: 11px; padding: 0 4px;">✕</button>
        </div>
      `;
    }

    listContainer.innerHTML = html;

    // 綁定好友 checkbox 點擊事件
    listContainer.querySelectorAll('.ro-h-friend-cb').forEach(cb => {
      cb.onchange = () => {
        const fName = cb.dataset.friend;
        if (cb.checked) {
          if (!config.partyInviteFriends.includes(fName)) {
            config.partyInviteFriends.push(fName);
          }
        } else {
          config.partyInviteFriends = config.partyInviteFriends.filter(n => n !== fName);
        }
        saveConfig();
        renderFriendsListUI();
      };
    });

    // 綁定移除按鈕
    listContainer.querySelectorAll('.ro-h-del-friend').forEach(btn => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const fName = btn.dataset.friend;
        config.partyInviteFriends = (config.partyInviteFriends || []).filter(n => n !== fName);
        saveConfig();
        renderFriendsListUI();
      };
    });
  }

  function createFloatingPanel() {
    const existing = document.getElementById('ro-helper-panel');
    if (existing) existing.remove();

    const panel = document.createElement('div');
    panel.id = 'ro-helper-panel';
    panel.innerHTML = `
      <style>
        /* 🎰 燈籠節扭蛋動畫極速跳過樣式 */
        body.ro-skip-fe-anim .fe-reveal .fe-slot {
          --spin: 0.01s !important;
          --delay: 0s !important;
          animation-duration: 0.01s !important;
          animation-delay: 0s !important;
          transition: none !important;
        }
        body.ro-skip-fe-anim .fe-reel,
        body.ro-skip-fe-anim .fe-strip,
        body.ro-skip-fe-anim .fe-break {
          animation-duration: 0.01s !important;
          animation-delay: 0s !important;
          transition: none !important;
        }
        body.ro-skip-fe-anim .fe-tap {
          --done: 0.01s !important;
          animation-delay: 0s !important;
        }

        #ro-helper-panel {
          position: fixed;
          top: 15px;
          right: 15px;
          z-index: 99999999;
          width: 320px;
          background: rgba(15, 23, 42, 0.94);
          color: #f8fafc;
          border-radius: 12px;
          box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.6), 0 0 0 1px rgba(255, 255, 255, 0.12);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Microsoft JhengHei", sans-serif;
          font-size: 13px;
          backdrop-filter: blur(8px);
          user-select: none;
          overflow: hidden;
          transition: all 0.2s ease;
        }
        #ro-helper-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 10px 14px;
          background: linear-gradient(135deg, rgba(30, 41, 59, 0.95), rgba(15, 23, 42, 0.95));
          border-bottom: 1px solid rgba(255, 255, 255, 0.08);
          cursor: move;
        }
        #ro-helper-title {
          font-weight: 700;
          font-size: 14px;
          color: #38bdf8;
          display: flex;
          align-items: center;
          gap: 6px;
        }
        #ro-helper-min-btn {
          background: transparent;
          border: none;
          color: #94a3b8;
          cursor: pointer;
          font-size: 16px;
          line-height: 1;
          padding: 2px 6px;
          border-radius: 4px;
        }
        #ro-helper-min-btn:hover {
          color: #f8fafc;
          background: rgba(255, 255, 255, 0.1);
        }
        #ro-helper-body {
          padding: 12px 14px;
          display: ${config.minimized ? 'none' : 'flex'};
          flex-direction: column;
          gap: 9px;
          max-height: 80vh;
          overflow-y: auto;
        }
        /* 🥷 隱藏選卡介面 (背景自動選取) 樣式：純視覺隱藏，DOM 尺寸與內部事件結構完整保留 */
        #picker.ro-stealth-hide {
          opacity: 0 !important;
          pointer-events: none !important;
          transition: opacity 0.15s ease;
        }
        .ro-h-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          background: rgba(30, 41, 59, 0.45);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 7px;
          padding: 6px 10px;
          box-sizing: border-box;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .ro-h-row:hover {
          background: rgba(51, 65, 85, 0.55);
          border-color: rgba(255, 255, 255, 0.18);
        }
        .ro-h-row-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
          background: rgba(30, 41, 59, 0.45);
          border: 1px solid rgba(255, 255, 255, 0.08);
          border-radius: 7px;
          padding: 7px 10px;
          box-sizing: border-box;
          transition: background 0.15s ease, border-color 0.15s ease;
        }
        .ro-h-row-group:hover {
          background: rgba(51, 65, 85, 0.55);
          border-color: rgba(255, 255, 255, 0.18);
        }
        .ro-h-label {
          font-size: 12px;
          font-weight: 500;
          color: #f1f5f9;
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .ro-h-status-box {
          background: rgba(0, 0, 0, 0.35);
          border: 1px solid rgba(255, 255, 255, 0.06);
          border-radius: 6px;
          padding: 6px 10px;
          font-size: 12px;
          color: #cbd5e1;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .ro-h-status-line {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .ro-h-badge {
          display: inline-block;
          padding: 1px 6px;
          border-radius: 4px;
          font-size: 11px;
          font-weight: 600;
          background: #0284c7;
          color: white;
        }
        .ro-h-switch {
          position: relative;
          display: inline-block;
          width: 36px;
          height: 20px;
        }
        .ro-h-switch input {
          opacity: 0;
          width: 0;
          height: 0;
        }
        .ro-h-slider {
          position: absolute;
          cursor: pointer;
          top: 0; left: 0; right: 0; bottom: 0;
          background-color: #334155;
          transition: .3s;
          border-radius: 20px;
        }
        .ro-h-slider:before {
          position: absolute;
          content: "";
          height: 14px;
          width: 14px;
          left: 3px;
          bottom: 3px;
          background-color: white;
          transition: .3s;
          border-radius: 50%;
        }
        input:checked + .ro-h-slider {
          background-color: #0ea5e9;
        }
        input:checked + .ro-h-slider:before {
          transform: translateX(16px);
        }
        .ro-h-btn-main {
          width: 100%;
          padding: 8px;
          border: none;
          border-radius: 6px;
          font-weight: 600;
          font-size: 13px;
          cursor: pointer;
          transition: background 0.2s;
        }
        .ro-h-btn-start {
          background: #10b981;
          color: #ffffff;
        }
        .ro-h-btn-start:hover {
          background: #059669;
        }
        .ro-h-btn-stop {
          background: #ef4444;
          color: #ffffff;
        }
        .ro-h-btn-stop:hover {
          background: #dc2626;
        }
        .ro-h-btn-test {
          background: rgba(56, 189, 248, 0.15);
          border: 1px solid rgba(56, 189, 248, 0.35);
          color: #38bdf8;
          border-radius: 6px;
          padding: 5px 8px;
          font-size: 11px;
          cursor: pointer;
          width: 100%;
          font-weight: 600;
        }
        .ro-h-btn-test:hover {
          background: rgba(56, 189, 248, 0.25);
        }
        .ro-h-btn-history {
          background: rgba(16, 185, 129, 0.15);
          border: 1px solid rgba(16, 185, 129, 0.35);
          color: #34d399;
          border-radius: 6px;
          padding: 5px 8px;
          font-size: 11px;
          cursor: pointer;
          width: 100%;
          font-weight: 600;
          transition: background 0.15s ease;
        }
        .ro-h-btn-history:hover {
          background: rgba(16, 185, 129, 0.25);
        }
        #ro-helper-panel button {
          box-shadow: none;
          outline: none;
          font-family: inherit;
        }
        .ro-h-btn-sub {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border-radius: 4px;
          cursor: pointer;
          font-weight: 600;
          outline: none !important;
          box-shadow: none !important;
          margin: 0 !important;
          box-sizing: border-box;
          line-height: 1;
          transition: background 0.15s ease, border-color 0.15s ease, filter 0.15s ease;
        }
        .ro-h-btn-sub:hover {
          filter: brightness(1.15);
        }
        .ro-h-btn-sub:active {
          filter: brightness(0.92);
        }
        .ro-h-kofi-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          padding: 6px 10px;
          background: linear-gradient(135deg, #ff5e5b, #ff8c42);
          color: #ffffff !important;
          text-decoration: none;
          border-radius: 6px;
          font-weight: 700;
          font-size: 12px;
          box-shadow: 0 2px 8px rgba(255, 94, 91, 0.35);
          transition: transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease;
        }
        .ro-h-kofi-btn:hover {
          filter: brightness(1.1);
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(255, 94, 91, 0.5);
        }
        .ro-h-kofi-header-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          width: 22px;
          height: 22px;
          background: linear-gradient(135deg, #ff5e5b, #ff8c42);
          color: #ffffff !important;
          text-decoration: none;
          border-radius: 6px;
          font-size: 13px;
          line-height: 1;
          box-shadow: 0 2px 6px rgba(255, 94, 91, 0.4);
          transition: transform 0.15s ease, box-shadow 0.15s ease, filter 0.15s ease;
          cursor: pointer;
        }
        .ro-h-kofi-header-btn:hover {
          filter: brightness(1.15);
          transform: scale(1.1);
          box-shadow: 0 3px 10px rgba(255, 94, 91, 0.65);
        }
        .ro-h-input {
          background: rgba(0, 0, 0, 0.4);
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 4px;
          color: white;
          padding: 3px 6px;
          font-size: 12px;
          outline: none;
        }
        .ro-h-select {
          background: #1e293b;
          border: 1px solid rgba(255, 255, 255, 0.15);
          border-radius: 4px;
          color: white;
          padding: 3px 6px;
          font-size: 12px;
          outline: none;
        }
        .ro-h-input-full {
          width: 100%;
          box-sizing: border-box;
          margin-top: 4px;
        }
        .ro-h-stats {
          font-size: 11px;
          color: #94a3b8;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          padding-top: 8px;
          line-height: 1.5;
        }
        .ro-h-stats-reset-btn {
          background: rgba(239, 68, 68, 0.15);
          color: #fca5a5;
          border: 1px solid rgba(239, 68, 68, 0.3);
          border-radius: 4px;
          padding: 1px 5px;
          font-size: 10px;
          cursor: pointer;
          transition: all 0.2s;
          margin-left: 6px;
          white-space: nowrap;
        }
        .ro-h-stats-reset-btn:hover {
          background: rgba(239, 68, 68, 0.35);
          color: #ffffff;
        }
        .ro-h-stats b {
          color: #f1f5f9;
        }
        .ro-h-skill-tag {
          display: inline-block;
          font-size: 11px;
          padding: 2px 6px;
          background: rgba(255, 255, 255, 0.08);
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 4px;
          cursor: pointer;
          margin: 2px 2px;
          transition: all 0.15s ease;
        }
        .ro-h-skill-tag.active {
          background: rgba(14, 165, 233, 0.25);
          border-color: #0ea5e9;
          color: #38bdf8;
          font-weight: 600;
        }
      </style>

            <div id="ro-helper-header">
        <div id="ro-helper-title" style="display: flex; align-items: center; gap: 7px;">
          <a href="https://github.com/hijacker4163/ro-survivors-helper" target="_blank" rel="noopener noreferrer" title="🐰 Martian Rabbit (火星兔子程式員) - GitHub Repo" style="display: flex; align-items: center; text-decoration: none;">
            <img id="ro-h-logo" src="${MARTIAN_RABBIT_LOGO}" alt="Logo" style="width: 26px; height: 26px; border-radius: 6px; object-fit: cover; border: 1px solid rgba(56, 189, 248, 0.4); box-shadow: 0 0 6px rgba(56, 189, 248, 0.35); cursor: pointer; transition: transform 0.15s ease;" onmouseover="this.style.transform='scale(1.15)'" onmouseout="this.style.transform='scale(1.0)'">
          </a>
          <div style="display: flex; flex-direction: column; line-height: 1.25;">
            <span style="font-weight: 700; color: #f8fafc; font-size: 13px; letter-spacing: 0.3px;">
              ${t('title')}
            </span>
            <div style="display: flex; align-items: center; gap: 4px; margin-top: 2px;">
              <span style="font-size: 9.5px; font-weight: 600; padding: 0.5px 4px; border-radius: 3px; background: ${IS_HANS_SERVER ? 'rgba(56, 189, 248, 0.2)' : 'rgba(148, 163, 184, 0.2)'}; color: ${IS_HANS_SERVER ? '#38bdf8' : '#cbd5e1'}; border: 1px solid ${IS_HANS_SERVER ? 'rgba(56, 189, 248, 0.4)' : 'rgba(148, 163, 184, 0.3)'};">
                ${IS_HANS_SERVER ? '台版 HANS' : '國際版'}
              </span>
              <small style="color: #38bdf8; font-size: 10.5px; font-weight: 600;">v${SCRIPT_VERSION}</small>
            </div>
          </div>
        </div>
        <div style="display: flex; align-items: center; gap: 6px;">
          <button id="ro-helper-lang-btn" class="ro-h-lang-header-btn" style="background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2); color: #cbd5e1; font-size: 11px; padding: 2px 6px; border-radius: 4px; cursor: pointer; line-height: 1.2;" title="切換語言 / Switch Language (中文/English)">${config.lang === 'en' ? '🌐 中文' : '🌐 EN'}</button>
          <a href="https://ko-fi.com/martianrabbit" target="_blank" rel="noopener noreferrer" class="ro-h-kofi-header-btn" title="☕ ${t('buy_coffee')}">☕</a>
          <button id="ro-helper-min-btn" title="最小化/展開">${config.minimized ? '＋' : '—'}</button>
        </div>
      </div>

      <div id="ro-helper-body">
        <div class="ro-h-status-box">
          <div class="ro-h-status-line">
            <span>${t('status_title')} <span id="ro-h-status-text" style="color: #38bdf8;">${config.enabled ? t('status_running') : t('status_standby')}</span></span>
          </div>
        </div>

        <button class="ro-h-btn-main ${config.enabled ? 'ro-h-btn-stop' : 'ro-h-btn-start'}" id="ro-h-toggle-btn">
          ${config.enabled ? t('btn_stop') : t('btn_start')}
        </button>

        <!-- 🎭 當前職業展示按鈕與快速切換方塊抽屜 -->
        <div style="background: rgba(30, 41, 59, 0.45); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 8px; padding: 6px 10px;">
          <div style="display: flex; align-items: center; justify-content: space-between;">
            <span class="ro-h-label">${t('current_job')}</span>
            <button type="button" id="ro-h-job-toggle-btn" style="background: rgba(14, 165, 233, 0.15); border: 1px solid rgba(56, 189, 248, 0.4); border-radius: 6px; padding: 4px 10px; color: #38bdf8; font-size: 11.5px; font-weight: 700; cursor: pointer; display: flex; align-items: center; gap: 6px; transition: all 0.15s ease;">
              <span id="ro-h-job-curr-title">${JOB_DATABASE[config.selectedJob]?.icon || '🎭'} ${JOB_DATABASE[config.selectedJob]?.name || config.selectedJob}</span>
              <span id="ro-h-job-arrow" style="font-size: 10px; color: #94a3b8;">▼ 切換</span>
            </button>
          </div>

          <!-- 全職業方塊按鈕清單 (點擊展開，無原生下拉失焦縮回問題) -->
          <div id="ro-h-job-drawer" style="display: none; margin-top: 8px; padding-top: 8px; border-top: 1px dashed rgba(255, 255, 255, 0.1); max-height: 220px; overflow-y: auto; scrollbar-width: thin;">
            <div style="font-size: 10px; font-weight: 700; color: #94a3b8; margin-bottom: 5px;">🌱 ${config.lang === 'en' ? '1st Classes (Basic)' : '一轉基礎職業'}</div>
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; margin-bottom: 8px;">
              ${[
                ['swordsman', '⚔️ 劍士'], ['mage', '🔮 魔法師'], ['archer', '🏹 弓箭手'],
                ['acolyte', '✝️ 服事'], ['thief', '🗡️ 盜賊'], ['merchant', '💰 商人'],
                ['taekwon', '🥋 跆拳'], ['ninja', '🥷 忍者'], ['gunslinger', '🔫 神槍手']
              ].map(([k, name]) => {
                const isSel = config.selectedJob === k;
                return `<button type="button" class="ro-job-chip-btn ${isSel ? 'active' : ''}" data-job="${k}" style="padding: 5px 4px; font-size: 11px; font-weight: 600; cursor: pointer; border-radius: 5px; border: 1px solid ${isSel ? '#38bdf8' : 'rgba(255,255,255,0.1)'}; background: ${isSel ? 'rgba(56, 189, 248, 0.25)' : 'rgba(15, 23, 42, 0.6)'}; color: ${isSel ? '#38bdf8' : '#cbd5e1'}; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${name}</button>`;
              }).join('')}
            </div>

            <div style="font-size: 10px; font-weight: 700; color: #a78bfa; margin-bottom: 5px;">⚡ ${config.lang === 'en' ? '2nd Classes (Advanced)' : '二轉進階職業'}</div>
            <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px;">
              ${[
                ['knight', '🐎 騎士'], ['crusader', '🛡️ 十字軍'], ['wizard', '🧙‍♂️ 巫師'],
                ['sage', '📖 賢者'], ['hunter', '🦅 獵人'], ['bard', '🎵 詩人/舞孃'],
                ['priest', '✨ 祭司'], ['monk', '🥋 武僧'], ['assassin', '🗡️ 刺客'],
                ['rogue', '🎭 流氓'], ['blacksmith', '🔨 鐵匠'], ['alchemist', '🧪 鍊金'],
                ['star_gladiator', '☀️ 拳聖'], ['soul_linker', '👻 悟靈士']
              ].map(([k, name]) => {
                const isSel = config.selectedJob === k;
                return `<button type="button" class="ro-job-chip-btn ${isSel ? 'active' : ''}" data-job="${k}" style="padding: 5px 4px; font-size: 11px; font-weight: 600; cursor: pointer; border-radius: 5px; border: 1px solid ${isSel ? '#a78bfa' : 'rgba(255,255,255,0.1)'}; background: ${isSel ? 'rgba(167, 139, 250, 0.25)' : 'rgba(15, 23, 42, 0.6)'}; color: ${isSel ? '#c084fc' : '#cbd5e1'}; text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${name}</button>`;
              }).join('')}
            </div>
          </div>
        </div>

        <div id="ro-h-job-skills-container"></div>

        <!-- 🗺️ 出發關卡、周目與難度整合配置入口 -->
        <div style="background: rgba(15, 23, 42, 0.6); border: 1px solid rgba(255, 255, 255, 0.1); border-radius: 8px; padding: 10px; margin: 4px 0 6px;">
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <span style="font-size: 11px; font-weight: 700; color: #94a3b8; display: flex; align-items: center; gap: 4px;">
              ${t('stage_summary_label')}
            </span>
            <button type="button" id="ro-h-open-diff-btn" class="ro-h-btn-secondary" style="padding: 3px 8px; font-size: 11px; background: rgba(14, 165, 233, 0.2); border: 1px solid rgba(14, 165, 233, 0.4); color: #38bdf8; font-weight: 600; border-radius: 5px; cursor: pointer;">
              ⚙️ ${config.lang === 'en' ? 'Config' : '配置'}
            </button>
          </div>
          <!-- TextView 唯讀即時展示摘要框 -->
          <div id="ro-h-stage-summary-text" style="background: rgba(30, 41, 59, 0.7); border: 1px solid rgba(56, 189, 248, 0.25); border-radius: 6px; padding: 7px 10px; font-size: 11px; font-weight: 600; color: #38bdf8; line-height: 1.4; word-break: break-all; text-align: center; cursor: pointer;" title="${config.lang === 'en' ? 'Click to configure stage, lap, level-up mode & difficulty' : '點擊即可開啟關卡、周目、升級與難度配置彈窗'}">
            ${getStageDifficultySummary()}
          </div>
        </div>

        ${IS_HANS_SERVER ? '' : `

        <div class="ro-h-row">
          <span class="ro-h-label">${t('auto_festival_gacha')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-festival-gacha" ${config.autoFestivalGacha ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>
        `}

        <div class="ro-h-row">
          <span class="ro-h-label">${t('auto_lobby')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-lobby" ${config.autoSelectLobby ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <div class="ro-h-row">
          <span class="ro-h-label">${t('auto_resume')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-resume" ${config.autoResume ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <div class="ro-h-row">
          <span class="ro-h-label" title="${t('background_mode_tip')}">${t('background_mode')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-background-mode" ${config.backgroundMode ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <!-- 🔑 自動登入與選角色設定 -->
        <div class="ro-h-row-group">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="ro-h-label" title="${t('auto_login_tip')}">${t('auto_login')}</span>
            <label class="ro-h-switch">
              <input type="checkbox" id="ro-h-auto-login" ${config.autoLogin ? 'checked' : ''}>
              <span class="ro-h-slider"></span>
            </label>
          </div>
          <div id="ro-h-auto-login-sub" style="display: ${config.autoLogin ? 'flex' : 'none'}; align-items: center; justify-content: space-between; font-size: 11px; margin-top: 4px;">
            <span style="color: #cbd5e1;" title="${t('char_slot_tip')}">${t('char_slot_label')}</span>
            <input type="number" class="ro-h-input" id="ro-h-char-slot" value="${config.charSlot || 1}" min="1" max="15" step="1" style="width: 55px; text-align: center;" title="${t('char_slot_tip')}">
          </div>
        </div>

        <!-- 🔄 大廳卡死 4 分鐘超時自動重整 -->
        <div class="ro-h-row">
          <span class="ro-h-label" title="${t('auto_reload_lobby_tip')}">${t('auto_reload_lobby')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-reload-lobby-idle" ${config.autoReloadOnLobbyIdle ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <div class="ro-h-row">
          <span class="ro-h-label">${t('auto_enter_map')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-enter-map" ${config.autoEnterMap ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <!-- 👥 組隊功能 (求穩整合版) -->
        <div class="ro-h-row-group">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="ro-h-label" title="${t('party_feature_tip')}">${t('party_feature')}</span>
            <label class="ro-h-switch">
              <input type="checkbox" id="ro-h-party-enabled" ${config.partyEnabled ? 'checked' : ''}>
              <span class="ro-h-slider"></span>
            </label>
          </div>
          <div id="ro-h-party-sub" style="display: ${config.partyEnabled ? 'block' : 'none'}; font-size: 11px; margin-top: 4px;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
              <span style="color: #cbd5e1;">${t('party_role')}</span>
              <select class="ro-h-select" id="ro-h-party-role" style="width: 155px; font-size: 11px; padding: 2px 4px;">
                <option value="leader" ${config.partyRole === 'leader' ? 'selected' : ''}>${t('role_leader')}</option>
                <option value="member" ${config.partyRole === 'member' ? 'selected' : ''}>${t('role_member')}</option>
              </select>
            </div>

            <!-- 隊長邀請名單專用區 -->
            <div id="ro-h-leader-friends-box" style="display: ${config.partyRole === 'leader' ? 'block' : 'none'}; border-top: 1px dashed rgba(255,255,255,0.12); padding-top: 4px;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 3px;">
                <span style="color: #7dd3fc; font-weight: 600;">${t('target_teammates')}</span>
                <button type="button" id="ro-h-refresh-friends" class="ro-h-btn-sub" style="padding: 2px 8px; font-size: 10px; background: rgba(56, 189, 248, 0.2); border: 1px solid rgba(56, 189, 248, 0.4); color: #38bdf8;" title="${t('refresh_friends')}">${t('refresh_friends')}</button>
              </div>
              <div id="ro-h-friends-list" style="max-height: 120px; overflow-y: auto; background: rgba(0,0,0,0.3); border-radius: 4px; padding: 4px; border: 1px solid rgba(255,255,255,0.08);">
              </div>
              <div style="display: flex; gap: 4px; margin-top: 4px; align-items: stretch;">
                <input type="text" id="ro-h-add-friend-input" class="ro-h-input" placeholder="${t('add_friend_placeholder')}" style="flex: 1; font-size: 11px; padding: 3px 6px; height: 24px; box-sizing: border-box;">
                <button type="button" id="ro-h-add-friend-btn" class="ro-h-btn-sub" style="font-size: 11px; padding: 0 10px; height: 24px; background: #0284c7; border: 1px solid #0284c7; color: #ffffff;" title="${t('add_friend_btn')}">${t('add_friend_btn')}</button>
              </div>
            </div>

            <!-- 隊員狀態說明專用區 -->
            <div id="ro-h-member-info-box" style="display: ${config.partyRole === 'member' ? 'block' : 'none'}; border-top: 1px dashed rgba(255,255,255,0.12); padding-top: 4px; color: #94a3b8; font-size: 10px; line-height: 1.4;">
              ${t('member_info_desc')}
            </div>
          </div>
        </div>

        <!-- 🛡️ 一鍵解除組隊回歸單人按鈕 (防卡死救援) -->
        <div style="margin: 4px 0 8px 0;">
          <button type="button" id="ro-h-reset-solo-btn" class="ro-h-btn-test" style="background: rgba(239, 68, 68, 0.2); border: 1px solid rgba(239, 68, 68, 0.45); color: #fca5a5; font-size: 11px; padding: 5px 8px; cursor: pointer; border-radius: 6px; width: 100%; text-align: center; font-weight: 600;" title="${t('tip_reset_solo')}">
            ${t('btn_reset_solo')}
          </button>
        </div>

        <!-- 🏃 戰鬥自動走位設定 -->
        <div class="ro-h-row-group">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="ro-h-label" title="${t('auto_movement_tip')}">${t('auto_movement')}</span>
            <label class="ro-h-switch">
              <input type="checkbox" id="ro-h-auto-movement" ${config.autoMovement !== false ? 'checked' : ''}>
              <span class="ro-h-slider"></span>
            </label>
          </div>
          <div id="ro-h-movement-sub" style="display: ${config.autoMovement !== false ? 'block' : 'none'}; font-size: 11px; margin-top: 4px; border-top: 1px dashed rgba(255,255,255,0.08); padding-top: 4px;">
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px;">
              <span style="color: #cbd5e1;">${t('movement_mode')}</span>
              <select class="ro-h-select" id="ro-h-movement-mode" style="width: 155px; font-size: 11px; padding: 2px 4px;">
                <option value="smart_loot" ${config.movementMode === "smart_loot" ? "selected" : ""}>${t('mode_smart_loot')}</option>
                <option value="orbital" ${config.movementMode === "orbital" ? "selected" : ""}>${t('mode_orbital')}</option>
                <option value="stationary_defense" ${config.movementMode === "stationary_defense" ? "selected" : ""}>${t('mode_stationary_defense')}</option>
              </select>
            </div>
            <div id="ro-h-kiting-radius-row" style="display: ${config.movementMode === 'orbital' ? 'flex' : 'none'}; align-items: center; justify-content: space-between;">
              <span style="color: #94a3b8;" title="${t('kiting_radius_tip')}">${t('kiting_radius')}</span>
              <div style="display: flex; align-items: center; gap: 4px;">
                <input type="range" id="ro-h-kiting-radius" min="100" max="1000" step="20" value="${config.kitingRadius || 800}" style="width: 85px; cursor: pointer;">
                <span id="ro-h-kiting-radius-val" style="color: #38bdf8; font-weight: 600; width: 48px; text-align: right;">${config.kitingRadius || 800}px</span>
              </div>
            </div>
          </div>
        </div>

        <div class="ro-h-row">
          <span class="ro-h-label">${t('auto_pick_card')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-pick-card" ${config.autoPickCard ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <!-- 智慧重刷與隱藏選卡介面功能已依需求移除以減少冗餘與錯誤可能 -->

        <div class="ro-h-row">
          <span class="ro-h-label">${t('pick_delay')}</span>
          <input type="number" class="ro-h-input" id="ro-h-delay" value="${config.pickDelayMs}" min="1200" max="3500" step="50" style="width: 70px; text-align: right;" title="防反作弊偵測安全推薦 ≥1300ms">
        </div>

        <!-- 🎁 自動組隊分寶 (Loot Roll) -->
        <div class="ro-h-row-group">
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span class="ro-h-label">${t('auto_loot_roll')}</span>
            <label class="ro-h-switch">
              <input type="checkbox" id="ro-h-loot-roll" ${config.autoLootRoll ? 'checked' : ''}>
              <span class="ro-h-slider"></span>
            </label>
          </div>
          <div style="display: flex; align-items: center; justify-content: space-between; font-size: 11px; padding-top: 4px; border-top: 1px dashed rgba(255,255,255,0.08);">
            <span style="color: #94a3b8;">${t('loot_mode')}</span>
            <select class="ro-h-select" id="ro-h-loot-mode" style="width: 155px; font-size: 11px; padding: 2px 4px;">
              <option value="greed_need_legendary" ${config.lootRollMode === 'greed_need_legendary' ? 'selected' : ''}>${t('loot_greed_need')}</option>
              <option value="all_greed" ${config.lootRollMode === 'all_greed' ? 'selected' : ''}>${t('loot_all_greed')}</option>
              <option value="all_pass" ${config.lootRollMode === 'all_pass' ? 'selected' : ''}>${t('loot_all_pass')}</option>
            </select>
          </div>
        </div>

        <div class="ro-h-row">
          <span class="ro-h-label">${t('auto_restart')}</span>
          <label class="ro-h-switch">
            <input type="checkbox" id="ro-h-restart" ${config.autoRestart ? 'checked' : ''}>
            <span class="ro-h-slider"></span>
          </label>
        </div>

        <button class="ro-h-btn-test" id="ro-h-test-btn" style="display: none;" title="立即強制觸發一次選卡檢驗與特權診斷">
          ${t('test_btn')}
        </button>

        <button class="ro-h-btn-history" id="ro-h-history-btn" title="查看技能與道具選擇歷史紀錄">
          ${t('history_btn')}
        </button>

        <div class="ro-h-stats" id="ro-h-stats" title="${t('stats_tooltip') || '雙擊可重設所有統計數據'}">
          <span>${t('stats_runs')}: <b>${config.stats.runsStarted || 0}</b></span> | <span style="color: #34d399;">${t('stats_victories')}: <b>${config.stats.victories || 0}</b></span> | <span style="color: ${(config.stats.deaths || 0) > 0 ? '#f87171' : '#cbd5e1'};">${t('stats_deaths')}: <b>${config.stats.deaths || 0}</b></span> | <span style="color: ${(config.stats.aborted || 0) > 0 ? '#fbbf24' : '#cbd5e1'};" title="手動放棄 / ESC退出 / 斷線">${t('stats_aborted')}: <b>${config.stats.aborted || 0}</b></span>
        </div>

        <!-- 🐰 開發者資訊與請喝咖啡贊助按鈕 -->
        <div class="ro-h-footer-box" style="margin-top: 2px; padding-top: 8px; border-top: 1px dashed rgba(255, 255, 255, 0.12); display: flex; flex-direction: column; gap: 6px;">
          <div style="display: flex; align-items: center; justify-content: space-between; font-size: 11px; color: #94a3b8;">
            <span>🐰 <b>${t('developer')}</b></span>
            <span style="color: #cbd5e1;" title="位於南半球從火星下來的兔子程式員">${t('dev_info')}</span>
          </div>
          <a href="https://ko-fi.com/martianrabbit" target="_blank" rel="noopener noreferrer" class="ro-h-kofi-btn" title="位於南半球從火星下來的兔子程式員，感謝您的支持！">
            <span>☕</span> ${t('buy_coffee')}
          </a>
        </div>
      </div>
    `;

    document.body.appendChild(panel);

    // 綁定 UI 元素
    statusTextEl = document.getElementById('ro-h-status-text');
    statsEl = document.getElementById('ro-h-stats');
    stateBadgeEl = document.getElementById('ro-h-badge');
    jobSkillsContainer = document.getElementById('ro-h-job-skills-container');

    if (statsEl) {
      statsEl.ondblclick = () => {
        resetAllStats();
      };
    }

    const minBtn = document.getElementById('ro-helper-min-btn');
    const bodyEl = document.getElementById('ro-helper-body');
    const toggleBtn = document.getElementById('ro-h-toggle-btn');
    const jobToggleBtn = document.getElementById('ro-h-job-toggle-btn');
    const jobDrawer = document.getElementById('ro-h-job-drawer');
    const jobArrow = document.getElementById('ro-h-job-arrow');
    const jobCurrTitle = document.getElementById('ro-h-job-curr-title');

    if (jobToggleBtn && jobDrawer) {
      jobToggleBtn.onclick = () => {
        const isShown = jobDrawer.style.display !== 'none';
        jobDrawer.style.display = isShown ? 'none' : 'block';
        if (jobArrow) jobArrow.textContent = isShown ? '▼ 切換' : '▲ 收合';
      };
    }

    panel.querySelectorAll('.ro-job-chip-btn').forEach(chipBtn => {
      chipBtn.onclick = () => {
        const newJob = chipBtn.dataset.job;
        if (!newJob) return;
        config.selectedJob = newJob;
        saveConfig();

        // 更新按鈕標題
        if (jobCurrTitle) {
          const jInfo = JOB_DATABASE[newJob];
          jobCurrTitle.textContent = `${jInfo?.icon || '🎭'} ${jInfo?.name || newJob}`;
        }

        // 高亮當前選中的 chip
        panel.querySelectorAll('.ro-job-chip-btn').forEach(b => {
          const isTarget = b.dataset.job === newJob;
          b.style.borderColor = isTarget ? '#38bdf8' : 'rgba(255,255,255,0.1)';
          b.style.background = isTarget ? 'rgba(56, 189, 248, 0.25)' : 'rgba(15, 23, 42, 0.6)';
          b.style.color = isTarget ? '#38bdf8' : '#cbd5e1';
        });

        // 刷新技能清單
        renderJobSkills();
      };
    });
    const stageSel = document.getElementById('ro-h-stage');
    const festivalCb = document.getElementById('ro-h-festival');
    const lobbyCb = document.getElementById('ro-h-lobby');
    const resumeCb = document.getElementById('ro-h-resume');
    const enterCb = document.getElementById('ro-h-enter-map');
    const partyCheckCb = document.getElementById('ro-h-party-check');
    const pickCb = document.getElementById('ro-h-pick-card');
    const rerollCb = document.getElementById('ro-h-auto-reroll');
    const restartCb = document.getElementById('ro-h-restart');
    const delayInput = document.getElementById('ro-h-delay');
    const testBtn = document.getElementById('ro-h-test-btn');

        const logoImg = document.getElementById('ro-h-logo');
    if (logoImg) {
      logoImg.onclick = (e) => {
        showToast('🐰 Martian Rabbit (火星兔子程式員) 🚀', 2000);
      };
    }

    const langBtn = document.getElementById('ro-helper-lang-btn');
    if (langBtn) {
      langBtn.onclick = () => {
        config.lang = config.lang === 'en' ? 'zh' : 'en';
        saveConfig();
        createFloatingPanel();
        showToast(config.lang === 'en' ? '🌐 Switched to English' : '🌐 已切換為繁體中文', 1800);
      };
    }

    minBtn.onclick = () => {
      config.minimized = !config.minimized;
      bodyEl.style.display = config.minimized ? 'none' : 'flex';
      minBtn.textContent = config.minimized ? '＋' : '—';
      saveConfig();
    };

    toggleBtn.onclick = () => {
      setHelperEnabled(!config.enabled);
    };

    const openDiffBtn = document.getElementById('ro-h-open-diff-btn');
    if (openDiffBtn) {
      openDiffBtn.onclick = () => {
        openDifficultyModal();
      };
    }
    const summaryTv = document.getElementById('ro-h-stage-summary-text');
    if (summaryTv) {
      summaryTv.onclick = () => {
        openDifficultyModal();
      };
    }
    // 關卡、周目、升級方式與開箱排程已統一移至彈窗管理，即時更新摘要卡片
    updateStageSummaryTextView();

    const festivalGachaCb = document.getElementById('ro-h-festival-gacha');
    if (festivalGachaCb) {
      festivalGachaCb.onchange = () => {
        config.autoFestivalGacha = festivalGachaCb.checked;
        config.festivalGachaSkipAnim = festivalGachaCb.checked;
        saveConfig();
        showToast(config.autoFestivalGacha ? '🎰 已開啟燈籠節自動扭蛋 (優先 x9 / 極速跳過動畫)' : '🎰 已停用燈籠節自動扭蛋', 2000);
      };
    }

    // 優先循環燈籠節活動已整合至關卡選擇彈窗，由關卡選擇統一指定

    lobbyCb.onchange = () => { config.autoSelectLobby = lobbyCb.checked; saveConfig(); };
    resumeCb.onchange = () => { config.autoResume = resumeCb.checked; saveConfig(); };
    const bgModeCb = document.getElementById('ro-h-background-mode');
    if (bgModeCb) {
      bgModeCb.onchange = () => {
        config.backgroundMode = bgModeCb.checked;
        isBackgroundModeActive = config.backgroundMode;
        saveConfig();
        updateStatus(config.backgroundMode ? '🔄 已啟用允許縮小與切頁 (背景運行)' : '⏸️ 已停用縮小與切頁背景運行');
        console.log(`[RO Controller] 允許縮小/切頁背景運行: ${config.backgroundMode ? '開啟' : '關閉'}`);
      };
    }

    const autoLoginCb = document.getElementById('ro-h-auto-login');
    const autoLoginSub = document.getElementById('ro-h-auto-login-sub');
    const charSlotInput = document.getElementById('ro-h-char-slot');

    if (autoLoginCb) {
      autoLoginCb.onchange = () => {
        config.autoLogin = autoLoginCb.checked;
        if (autoLoginSub) autoLoginSub.style.display = config.autoLogin ? 'flex' : 'none';
        saveConfig();
        updateStatus(config.autoLogin ? `🔑 已開啟自動登入 (角色 #${config.charSlot || 1})` : '⏸️ 已停用自動登入');
      };
    }

    if (charSlotInput) {
      charSlotInput.onchange = () => {
        let val = parseInt(charSlotInput.value, 10);
        if (isNaN(val) || val < 1) val = 1;
        if (val > 15) val = 15;
        charSlotInput.value = val;
        config.charSlot = val;
        saveConfig();
        showToast(`👤 登入預設角色槽位已設為：#${val}`, 2000);
      };
    }

    const reloadLobbyIdleCb = document.getElementById('ro-h-reload-lobby-idle');
    if (reloadLobbyIdleCb) {
      reloadLobbyIdleCb.onchange = () => {
        if (reloadLobbyIdleCb.checked) {
          // 打開時彈出警告，告知使用者伺服器人數過多時可能需要排隊重新進場
          const ok = confirm(t('confirm_auto_reload_lobby'));
          if (!ok) {
            reloadLobbyIdleCb.checked = false;
            config.autoReloadOnLobbyIdle = false;
            saveConfig();
            return;
          }
          config.autoReloadOnLobbyIdle = true;
          updateStatus('🔄 已開啟大廳卡死 4 分鐘自動重整網頁 (防排隊提示已確認)');
          showToast('⚠️ 大廳超時重整已開啟：卡住4分鐘將重整 (F5)', 3000);
        } else {
          config.autoReloadOnLobbyIdle = false;
          updateStatus('⏸️ 已停用大廳卡死超時重整');
        }
        saveConfig();
      };
    }
    const partyEnabledCb = document.getElementById('ro-h-party-enabled');
    const partySub = document.getElementById('ro-h-party-sub');
    const partyRoleSel = document.getElementById('ro-h-party-role');
    const leaderFriendsBox = document.getElementById('ro-h-leader-friends-box');
    const memberInfoBox = document.getElementById('ro-h-member-info-box');
    const refreshFriendsBtn = document.getElementById('ro-h-refresh-friends');
    const addFriendInput = document.getElementById('ro-h-add-friend-input');
    const addFriendBtn = document.getElementById('ro-h-add-friend-btn');

    enterCb.onchange = () => {
      config.autoEnterMap = enterCb.checked;
      if (enterCb.checked) {
        if (config.partyEnabled && config.partyRole === 'member') {
          config.partyEnabled = false;
          config.autoAcceptPartyCheck = false;
          config.autoReParty = false;
          if (partyEnabledCb) partyEnabledCb.checked = false;
          if (partySub) partySub.style.display = 'none';
          clearPartyState(true);
        }
      }
      saveConfig();
    };

    if (partyEnabledCb) {
      partyEnabledCb.onchange = () => {
        config.partyEnabled = partyEnabledCb.checked;
        config.autoAcceptPartyCheck = config.partyEnabled;
        config.autoReParty = config.partyEnabled;
        if (partySub) partySub.style.display = config.partyEnabled ? 'block' : 'none';
        clearPartyState(true);

        if (config.partyEnabled && config.partyRole === 'member') {
          config.autoEnterMap = false;
          if (enterCb) enterCb.checked = false;
          updateStatus('🤝 已開啟組隊功能 (隊員模式：原地待命等待隊長邀請)');
        } else if (config.partyEnabled && config.partyRole === 'leader') {
          updateStatus('👑 已開啟組隊功能 (隊長模式：自動邀請好友出發)');
          renderFriendsListUI();
        } else {
          updateStatus('🚶 已關閉組隊功能');
        }
        saveConfig();
      };
    }

    if (partyRoleSel) {
      partyRoleSel.onchange = () => {
        config.partyRole = partyRoleSel.value;
        clearPartyState(true);
        if (leaderFriendsBox) {
          leaderFriendsBox.style.display = config.partyRole === 'leader' ? 'block' : 'none';
        }
        if (memberInfoBox) {
          memberInfoBox.style.display = config.partyRole === 'member' ? 'block' : 'none';
        }
        if (config.partyRole === 'member') {
          config.autoEnterMap = false;
          if (enterCb) enterCb.checked = false;
          updateStatus('🤝 已切換為隊員模式 (原地待命等待邀請與同意進場)');
        } else {
          updateStatus('👑 已切換為隊長模式 (邀請名單隊友並帶隊進場)');
          renderFriendsListUI();
        }
        saveConfig();
      };
    }

    const resetSoloBtn = document.getElementById('ro-h-reset-solo-btn');
    if (resetSoloBtn) {
      resetSoloBtn.onclick = () => {
        resetToSolo();
      };
    }

    if (refreshFriendsBtn) {
      refreshFriendsBtn.onclick = () => {
        updateStatus('👥 正在讀取遊戲最新好友清單...');
        refreshFriendsList();
        setTimeout(() => {
          renderFriendsListUI();
          showToast('👥 好友名單已刷新！', 1500);
        }, 350);
      };
    }

    if (addFriendBtn && addFriendInput) {
      const doAdd = () => {
        const val = addFriendInput.value.trim();
        if (!val) return;
        if (!config.partyInviteFriends.includes(val)) {
          config.partyInviteFriends.push(val);
          saveConfig();
          renderFriendsListUI();
          showToast(`👥 已加入目標組隊名單: ${val}`, 2000);
        }
        addFriendInput.value = '';
      };
      addFriendBtn.onclick = doAdd;
      addFriendInput.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          doAdd();
        }
      };
    }

    if (config.autoReParty && config.partyRole === 'leader') {
      renderFriendsListUI();
    }
    const autoMovementCb = document.getElementById('ro-h-auto-movement');
    const movementSub = document.getElementById('ro-h-movement-sub');
    const movementModeSel = document.getElementById('ro-h-movement-mode');
    const kitingRadiusRow = document.getElementById('ro-h-kiting-radius-row');
    const kitingRadiusRange = document.getElementById('ro-h-kiting-radius');
    const kitingRadiusVal = document.getElementById('ro-h-kiting-radius-val');

    if (autoMovementCb) {
      autoMovementCb.onchange = () => {
        config.autoMovement = autoMovementCb.checked;
        if (movementSub) movementSub.style.display = config.autoMovement ? 'block' : 'none';
        saveConfig();
        updateStatus(config.autoMovement ? '🏃 已開啟戰鬥自動走位 (智慧走位/風箏)' : '⏸️ 已停用戰鬥自動走位');
        if (!config.autoMovement) {
          stopBattleMovement();
        }
      };
    }

    if (movementModeSel) {
      movementModeSel.onchange = () => {
        config.movementMode = movementModeSel.value;
        if (kitingRadiusRow) {
          kitingRadiusRow.style.display = config.movementMode === 'orbital' ? 'flex' : 'none';
        }
        saveConfig();
      };
    }

    if (kitingRadiusRange) {
      kitingRadiusRange.oninput = () => {
        const val = parseInt(kitingRadiusRange.value, 10) || 800;
        if (kitingRadiusVal) kitingRadiusVal.textContent = val + 'px';
      };
      kitingRadiusRange.onchange = () => {
        const val = parseInt(kitingRadiusRange.value, 10) || 800;
        config.kitingRadius = val;
        if (kitingRadiusVal) kitingRadiusVal.textContent = val + 'px';
        saveConfig();
      };
    }

    pickCb.onchange = () => { config.autoPickCard = pickCb.checked; saveConfig(); };
    // 隱藏選卡與智慧重刷綁定已移除
    restartCb.onchange = () => { config.autoRestart = restartCb.checked; saveConfig(); };

    const lootRollCb = document.getElementById('ro-h-loot-roll');
    const lootModeSel = document.getElementById('ro-h-loot-mode');
    if (lootRollCb) {
      lootRollCb.onchange = () => {
        config.autoLootRoll = lootRollCb.checked;
        saveConfig();
      };
    }
    if (lootModeSel) {
      lootModeSel.onchange = () => {
        config.lootRollMode = lootModeSel.value;
        saveConfig();
      };
    }



    delayInput.onchange = () => {
      config.pickDelayMs = Math.max(1200, parseInt(delayInput.value) || 1450);
      delayInput.value = config.pickDelayMs;
      saveConfig();
    };

    testBtn.onclick = manualTestPick;

    const historyBtn = document.getElementById('ro-h-history-btn');
    if (historyBtn) {
      historyBtn.onclick = openHistoryModal;
    }

    // 拖曳功能
    const header = document.getElementById('ro-helper-header');
    let isDragging = false, startX, startY, initLeft, initTop;

    // 🛡️ 阻斷面板內部點擊事件冒泡至外部 Canvas / 全局監聽器，避免遊戲引擎奪取焦點導致下拉選單被關閉
    panel.addEventListener('mousedown', (e) => e.stopPropagation());
    panel.addEventListener('pointerdown', (e) => e.stopPropagation());

    header.onmousedown = (e) => {
      if (e.target === minBtn || e.target.closest('.ro-h-kofi-header-btn')) return;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = panel.getBoundingClientRect();
      initLeft = rect.left;
      initTop = rect.top;
      document.onmousemove = (e) => {
        if (!isDragging) return;
        panel.style.left = `${initLeft + e.clientX - startX}px`;
        panel.style.top = `${initTop + e.clientY - startY}px`;
        panel.style.right = 'auto';
      };
      document.onmouseup = () => {
        isDragging = false;
        document.onmousemove = null;
        document.onmouseup = null;
      };
    };

    renderJobSkills();
  }

  function renderJobSkills() {
    if (!jobSkillsContainer) return;
    const jobCurrTitle = document.getElementById('ro-h-job-curr-title');
    if (jobCurrTitle) {
      const jInfo = JOB_DATABASE[config.selectedJob];
      jobCurrTitle.textContent = `${jInfo?.icon || '🎭'} ${jInfo?.name || config.selectedJob}`;
    }
    const job = JOB_DATABASE[config.selectedJob];
    if (!job) {
      jobSkillsContainer.innerHTML = '';
      return;
    }

    const isEn = config.lang === 'en';
    const curCfg = getJobConfig(config.selectedJob);
    const focusCount = (curCfg.focus || []).length;
    const banishCount = (curCfg.banish || []).length;
    const curAffixes = config.preferredAffixes || [];
    const noneText = isEn ? 'None' : '無';
    const affixBadges = curAffixes.map(id => {
      const def = AFFIX_DEFINITIONS.find(a => a.id === id);
      return def ? def.badge : id;
    }).join(isEn ? ', ' : '、') || noneText;

    const curItemFocus = config.itemSettings?.focus || [];
    const curItemBanish = config.itemSettings?.banish || [];
    const itemFocusNames = curItemFocus.map(id => {
      const it = RUN_ITEMS_DATABASE.find(x => x.id === id);
      return it ? (isEn ? (it.name_en || it.name_zh) : it.name_zh) : id;
    }).slice(0, 5).join(isEn ? ', ' : '、') + (curItemFocus.length > 5 ? '…' : '');
    const itemBanishNames = curItemBanish.map(id => {
      const it = RUN_ITEMS_DATABASE.find(x => x.id === id);
      return it ? (isEn ? (it.name_en || it.name_zh) : it.name_zh) : id;
    }).slice(0, 5).join(isEn ? ', ' : '、') + (curItemBanish.length > 5 ? '…' : '');

    const btnSkillsText = isEn ? `📋 Config [${job.name}] Skills & Affixes` : `📋 點此彈出【${job.name}】技能與詞綴偏好設定視窗`;
    const btnDeityText = isEn ? `👑 Config [${job.name}] Skill Deity (Lv 20)` : `👑 點此彈出【${job.name}】核心技能神祇 (Lv 20)`;
    const btnItemsText = IS_HANS_SERVER
      ? (isEn ? `🎒 Config Items & Deity Blessings` : `🎒 點此彈出【關卡道具/神祇】專注與放逐設定視窗`)
      : (isEn ? `🎒 Config Items & Artifacts` : `🎒 點此彈出【關卡道具與神器】專注與放逐設定視窗`);

    jobSkillsContainer.innerHTML = `
      <div style="background: rgba(0,0,0,0.3); padding: 8px 10px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.08); display: flex; flex-direction: column; gap: 8px;">
        <button id="ro-h-open-skills-modal-btn" class="ro-h-btn-test" style="background: rgba(14, 165, 233, 0.25); border: 1px solid #0ea5e9; color: #38bdf8; font-weight: 700; padding: 7px 10px; font-size: 12px; cursor: pointer; border-radius: 6px; box-shadow: 0 0 10px rgba(14, 165, 233, 0.2);">
          ${btnSkillsText}
        </button>
        <div style="font-size: 11px; color: #cbd5e1; line-height: 1.5; background: rgba(0,0,0,0.25); padding: 5px 8px; border-radius: 4px;">
          <span style="color: #34d399; font-weight: 600;">⭐ ${isEn ? 'Preferred' : '技能優先'} (${focusCount}${isEn ? '' : '個'})：</span>${(curCfg.focus || []).join(isEn ? ', ' : '、') || noneText}<br>
          <span style="color: #f87171; font-weight: 600;">🚫 ${isEn ? 'Avoid' : '不選技能'} (${banishCount}${isEn ? '' : '個'})：</span>${(curCfg.banish || []).join(isEn ? ', ' : '、') || noneText}<br>
          <span style="color: #38bdf8; font-weight: 600;">✨ ${isEn ? 'Preferred Affixes' : '偏好詞綴'} (${curAffixes.length}${isEn ? '' : '項'})：</span>${affixBadges}
        </div>

        ${!IS_HANS_SERVER ? `
        <button id="ro-h-open-deity-modal-btn" class="ro-h-btn-test" style="background: rgba(245, 158, 11, 0.22); border: 1px solid #f59e0b; color: #fbbf24; font-weight: 700; padding: 7px 10px; font-size: 12px; cursor: pointer; border-radius: 6px; box-shadow: 0 0 10px rgba(245, 158, 11, 0.2);">
          ${btnDeityText}
        </button>
        ` : ''}

        <button id="ro-h-open-items-modal-btn" class="ro-h-btn-test" style="background: rgba(168, 85, 247, 0.25); border: 1px solid #a855f7; color: #c084fc; font-weight: 700; padding: 7px 10px; font-size: 12px; cursor: pointer; border-radius: 6px; box-shadow: 0 0 10px rgba(168, 85, 247, 0.2);">
          ${btnItemsText}
        </button>
        <div style="font-size: 11px; color: #cbd5e1; line-height: 1.5; background: rgba(0,0,0,0.25); padding: 5px 8px; border-radius: 4px;">
          <span style="color: #c084fc; font-weight: 600;">🎯 ${isEn ? 'Item Focus' : '道具專注'} (${curItemFocus.length}${isEn ? '' : '個'})：</span>${itemFocusNames || noneText}<br>
          <span style="color: #f87171; font-weight: 600;">🚫 ${isEn ? 'Item Banish' : '道具放逐'} (${curItemBanish.length}${isEn ? '' : '個'})：</span>${itemBanishNames || noneText}<br>
          <span style="color: #38bdf8; font-weight: 600;">🛡️ ${isEn ? 'Deity Policy' : '神祇策略'}：</span>${config.neverReplaceDeity ? (isEn ? 'Never Replace (Protected)' : '已有時不替換 (保護中)') : (isEn ? 'Allowed' : '允許更換')}
        </div>
      </div>
    `;

    const openBtn = document.getElementById('ro-h-open-skills-modal-btn');
    if (openBtn) {
      openBtn.onclick = openSkillsModal;
    }
    const openDeityBtn = document.getElementById('ro-h-open-deity-modal-btn');
    if (openDeityBtn) {
      openDeityBtn.onclick = openSkillDeityModal;
    }

    const openItemsBtn = document.getElementById('ro-h-open-items-modal-btn');
    if (openItemsBtn) {
      openItemsBtn.onclick = openItemsModal;
    }
  }

  // ==========================================
  // 9. 事件監聽 (切換分頁快速自動解除暫停)
  // ==========================================
  document.addEventListener('visibilitychange', () => {
    if (config.autoResume && isVisible('pause')) {
      handlePause();
    }
  });

  window.addEventListener('blur', () => {
    // 🛡️ 當使用者正在操作面板或下拉選單時，嚴格禁止在 blur 時自動點擊暫停恢復，防止奪走焦點縮回選單
    if (config.autoResume && !isUserInteractingWithHelper()) {
      setTimeout(() => {
        if (!isUserInteractingWithHelper()) {
          handlePause();
        }
      }, 150);
    }
  });

  // ==========================================
  // [AutoSell 改版新增] 自動賣裝備模組
  // 功能：回城後自動前往礦石商人（或裝備商人），每裝備分類先用介面批量按品質選取，
  //       再逐件檢查已選格子、取消標記不符合面板設定者（Tier/品質/保護開關），其餘販賣。
  //       找不到批量 UI 的分類退回逐件 hover 標記。
  // 安全原則：讀不到 Tier、已裝備、上鎖/保護、價格 0 的一律不標記（寧可漏賣，不可誤賣）。
  // 預設 Dry-run：只標記與統計、列出清單，結束清除選取，不按販賣。
  // ==========================================
  const AUTOSELL_QUALITIES = ['普通', '優良', '稀有', '史詩', '傳說'];
  // v2 修正：只在「全部」分類一次遍歷（逐分類會重複計數/標記），卡片以 tooltip 類型跳過
  let autoSellRunning = false;
  let autoSellAbort = false;
  let autoSellPromise = null; // 進行中的流程；同世代重複呼叫回傳同一 Promise，不假完成
  let autoSellPromiseGen = -1;
  let autoSellPrevState = '';
  let autoSellArmedForSettlement = false;

  function autoSellSleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function autoSellStatus(text) {
    try { updateStatus('🛒 自動賣裝備：' + text); } catch (e) {}
    const el = document.getElementById('ro-autosell-status');
    if (el) el.textContent = text;
    console.log('[AutoSell] ' + text);
  }

  function autoSellVisible(el) {
    return !!(el && el.offsetWidth > 0 && el.offsetHeight > 0 && !el.classList.contains('hidden'));
  }

  function autoSellFindDialog() {
    const candidates = document.querySelectorAll('#npc-dialog, .npc-window, .ro-window');
    for (const el of candidates) {
      if (autoSellVisible(el)) return el;
    }
    return null;
  }

  function autoSellFindByText(root, regex, tags) {
    const els = root.querySelectorAll(tags || 'button, div, span, a, li');
    let best = null;
    for (const el of els) {
      if (!autoSellVisible(el)) continue;
      const text = (el.textContent || '').trim();
      if (text.length > 40) continue;
      if (regex.test(text)) {
        if (!best || text.length < (best.textContent || '').trim().length) best = el;
      }
    }
    return best;
  }

  function autoSellParseSelected(dialog) {
    const text = dialog ? (dialog.textContent || '') : '';
    const m = text.match(/已選\s*(\d+)\s*個\s*[·・]?\s*([\d,]+)?/);
    if (!m) return null;
    return { count: parseInt(m[1], 10), total: m[2] ? parseInt(m[2].replace(/,/g, ''), 10) : null };
  }

  function autoSellReadTooltipText() {
    const tips = document.querySelectorAll('[class*="tooltip"], [id*="tooltip"], .tip, [class*="tip-"], [class*="Tooltip"], [role="tooltip"]');
    let fallback = '';
    for (const tip of tips) {
      if (!autoSellVisible(tip)) continue;
      const text = (tip.textContent || '').trim();
      if (!text) continue;
      if (/Tier\s*\d+/i.test(text) || /正在裝備/.test(text)) return text;
      // 卡片 tooltip 可能沒有 Tier 字樣，仍要讀到才能正確跳過/診斷
      if (!fallback && /(卡片|卡普拉點數|傳說|史詩|稀有|優良|普通)/.test(text)) fallback = text;
    }
    return fallback;
  }

  // v8 速度優化：hover 後以 60ms 輪詢 tooltip（文字有變就立刻讀），
  // 一般 60~120ms 讀到；讀不到/未變才補發子元素 hover 再等 120ms。
  // 舊版固定等 280ms、讀不到再等 420ms，是逐件檢查慢的主因。
  // 輪詢「文字有變」也避免讀到上一件殘留的 tooltip 誤判 Tier。
  async function autoSellHoverAndRead(cell) {
    const titleText = cell.getAttribute('title') || cell.getAttribute('data-tip') || '';
    if (/Tier\s*\d+/i.test(titleText)) return titleText; // title 有完整資訊就不 hover
    const rect = cell.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const prevText = autoSellReadTooltipText();
    for (const type of ['mouseover', 'mousemove']) {
      cell.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: cx, clientY: cy }));
    }
    let text = '';
    for (let i = 0; i < 4; i++) {
      await autoSellSleep(60);
      text = autoSellReadTooltipText();
      if (text && text !== prevText) return text;
    }
    if (!text || text === prevText) {
      // tooltip 可能較慢出現（或與上一件同名同文）：對子元素補發 hover 再等一輪
      for (const child of cell.querySelectorAll('*')) {
        child.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true, clientX: cx, clientY: cy }));
      }
      await autoSellSleep(120);
      text = autoSellReadTooltipText();
    }
    return text || titleText;
  }

  // v8 格子預篩：不 hover 就能判定的先跳過（已裝備/上鎖/價格0/保護精煉/品質未勾），
  // 減少 hover 次數。品質由邊框顏色推估（橘傳說/紫史詩/藍稀有/綠優良/灰普通），
  // 只用於「未勾選品質」跳過，判不準（回傳空）就不跳過，仍走 tooltip 確認，不誤殺。
  function autoSellCellBorderQuality(cell) {
    try {
      const cs = getComputedStyle(cell);
      const color = cs.borderTopColor || cs.borderColor || '';
      const m = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (!m) return '';
      const r = +m[1] / 255, g = +m[2] / 255, b = +m[3] / 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
      if (d < 0.12) return '普通'; // 灰階邊框
      let h;
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h = Math.round(h * 60); if (h < 0) h += 360;
      if (h >= 15 && h < 50) return '傳說';   // 橘
      if (h >= 250 && h < 320) return '史詩'; // 紫
      if (h >= 185 && h < 250) return '稀有'; // 藍
      if (h >= 70 && h < 185) return '優良';  // 綠
      return '';
    } catch (e) { return ''; }
  }

  // 回傳跳過原因 key（對應 diag）或 ''（需 hover 確認）
  function autoSellCellPrefilter(cell, qualities) {
    const cellText = (cell.textContent || '').trim();
    if (cellText.includes('⇄')) return 'equipped';
    if (cellText.includes('🔒')) return 'locked';
    const nums = cellText.match(/[\d,]+/g);
    const price = nums && nums.length ? parseInt(nums[nums.length - 1].replace(/,/g, ''), 10) : null;
    if (!price || price <= 0) return 'priceZero';
    if (config.autoSellProtectRefined) {
      const refineMatch = cellText.match(/\+(\d+)/);
      const starMatch = cellText.match(/★(\d+)/);
      if ((refineMatch && parseInt(refineMatch[1], 10) > 0) ||
          (starMatch && parseInt(starMatch[1], 10) > 0)) return 'protectRefined';
    }
    const borderQuality = autoSellCellBorderQuality(cell);
    if (borderQuality && qualities[borderQuality] === false) return 'qualityFiltered';
    if (autoSellCellMarked(cell)) return 'alreadyMarked';
    return '';
  }

  function autoSellParseItem(cell, tooltipText) {
    const cellText = (cell.textContent || '').trim();
    const info = {
      name: '', tier: null, quality: '', price: null,
      equipped: false, locked: false, refined: false, carded: false, isCard: false, slot: ''
    };
    info.name = tooltipText.split(/[\/／\n]/)[0].trim() || cellText.slice(0, 30);
    // v10 Tier 優先從名稱後綴解析（・二章T6、・三章T8、・改⁵=Tier 8），tooltip 為輔；
    // 名稱後綴比 tooltip 全文可靠（tooltip 內文可能提及其他 Tier 數字誤判）。
    const nameTierMatch = info.name.match(/[一二三四]章\s*T(\d+)/) || info.name.match(/\bT(\d{1,2})\b/);
    if (nameTierMatch) info.tier = parseInt(nameTierMatch[1], 10);
    else if (/改⁵/.test(info.name)) info.tier = 8; // ・改⁵ 無 T 後綴，tooltip 實測 Tier 8
    else {
      const tierMatch = tooltipText.match(/Tier\s*(\d+)/i) || tooltipText.match(/[・·]?\s*[一二三四]章\s*T(\d+)/) || tooltipText.match(/\bT(\d{1,2})\b/);
      if (tierMatch) info.tier = parseInt(tierMatch[1], 10);
    }
    for (const q of AUTOSELL_QUALITIES) {
      if (tooltipText.includes(q)) { info.quality = q; break; }
    }
    const priceMatch = tooltipText.match(/([\d,]+)\s*(卡普拉點數|點數|Zeny|\bz\b)/i);
    if (priceMatch) info.price = parseInt(priceMatch[1].replace(/,/g, ''), 10);
    if (info.price === null) {
      const nums = cellText.match(/[\d,]+/g);
      if (nums && nums.length) info.price = parseInt(nums[nums.length - 1].replace(/,/g, ''), 10);
    }
    info.equipped = /正在裝備|已裝備/.test(tooltipText) || cellText.includes('⇄');
    info.locked = /上鎖|保護中|設為保護/.test(tooltipText) || cellText.includes('🔒');
    // v6 根因修正：格子左上顯示「+精煉★星級」，未精煉是「+0★0」，
    // 舊版 /\+\d+/ 把 +0 也判成已精煉，保護已精煉開啟時誤殺全部裝備（標記 0 件）。
    // 已精煉只認 +N 且 N>0，或 ★N 且 N>0。
    const refineMatch = cellText.match(/\+(\d+)/);
    const starMatch = cellText.match(/★(\d+)/);
    info.refined = !!((refineMatch && parseInt(refineMatch[1], 10) > 0) ||
                      (starMatch && parseInt(starMatch[1], 10) > 0));
    // 已插卡只認 tooltip 明示文字，不用 ◆ 等模糊符號（空卡槽也可能顯示 ◆ 類符號誤殺）
    info.carded = /已插卡|插卡中|已鑲嵌|鑲嵌了|卡槽.*已/.test(tooltipText);
    // v7 卡片硬性排除（雙重保險之二）：.6 的 isCard 要求 tooltip 含「卡片」且不含部位字眼，
    // 但卡片 tooltip 內文常提及可插部位（武器/飾品等），條件被部位字眼抵銷而誤選卡片。
    // 改為：名稱含「卡片」或 tooltip 類型標示卡片即排除；部位另行解析，部位不明也排除。
    const slotMatch = tooltipText.match(/(雙手武器|單手武器|武器|頭部|護甲|盾牌|披肩|鞋子|飾品)/);
    info.slot = slotMatch ? slotMatch[1] : '';
    info.isCard = /卡片/.test(info.name) || /[·・]\s*卡片|卡片\s*[·・]|類型[:：]?\s*卡片/.test(tooltipText);
    return info;
  }

  function autoSellFindCells(dialog) {
    // 物品格子啟發式：dialog 內尺寸約 30~100px、文字含價格數字、非分類/按鈕文字的葉節點
    const cells = [];
    const els = dialog.querySelectorAll('div, button, li');
    for (const el of els) {
      if (!autoSellVisible(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 28 || rect.width > 110 || rect.height < 28 || rect.height > 110) continue;
      const text = (el.textContent || '').trim();
      if (!/\d/.test(text)) continue;
      if (/^(全部|武器|頭部|護甲|盾牌|披肩|鞋子|飾品|卡片|販賣|購買|裝備|清除選取|一鍵販賣|按品質選取|依品質選取|品質選取|批量選取|一鍵選取|全選)/.test(text)) continue;
      if (text.length > 30) continue;
      // 避免父子重複：只取最內層符合者
      let hasMatchingChild = false;
      for (const child of el.children) {
        const cr = child.getBoundingClientRect();
        if (cr.width >= 28 && cr.width <= 110 && cr.height >= 28 && cr.height <= 110 && /\d/.test(child.textContent || '')) {
          hasMatchingChild = true;
          break;
        }
      }
      if (!hasMatchingChild) cells.push(el);
    }
    return cells;
  }

  // v5：互動提示必須精確匹配所選 NPC。已知提示：
  // 礦石商人「和商人說話 空白鍵」、裝備商人「和裝備商人交談 空白鍵」、
  // 遠征隊長「和船長說話 空白鍵」。.4 用寬鬆 regex（商人|說話|交談）會把
  // 船長提示誤判成已在商人旁按空白鍵，開錯遠征視窗。
  const AUTOSELL_NPC_PROMPTS = { '礦石商人': '和商人說話', '裝備商人': '和裝備商人交談' };

  function autoSellFindPrompt(npcName) {
    const phrase = AUTOSELL_NPC_PROMPTS[npcName];
    if (!phrase) return null;
    return autoSellFindByText(document.body, new RegExp(phrase + '.*空白鍵'));
  }

  function autoSellFindAnyPrompt() {
    // 任一 NPC 互動提示（用來判斷目前站在別的 NPC 旁，僅供狀態顯示/不互動）
    const el = autoSellFindByText(document.body, /和.+?(說話|交談).*空白鍵/);
    return el ? (el.textContent || '').trim() : '';
  }

  function autoSellPressSpace() {
    for (const type of ['keydown', 'keyup']) {
      const ev = new KeyboardEvent(type, { key: ' ', code: 'Space', keyCode: 32, which: 32, bubbles: true, cancelable: true });
      document.body.dispatchEvent(ev);
      document.dispatchEvent(new KeyboardEvent(type, { key: ' ', code: 'Space', keyCode: 32, which: 32, bubbles: true, cancelable: true }));
      window.dispatchEvent(new KeyboardEvent(type, { key: ' ', code: 'Space', keyCode: 32, which: 32, bubbles: true, cancelable: true }));
    }
  }

  function autoSellNpcLabel(npcName) {
    const labels = Array.from(document.querySelectorAll('#lobby-labels .lobby-name.npc'));
    return labels.find(el => (el.textContent || '').includes(npcName)) || null;
  }

  function autoSellLabelDistance(label) {
    if (!label) return Infinity;
    const rect = label.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return Infinity;
    const dx = (rect.left + rect.width / 2) - window.innerWidth / 2;
    const dy = (rect.top + rect.height / 2) - window.innerHeight / 2;
    return Math.hypot(dx, dy); // 角色在畫面中央，NPC 標籤距中央即約略距離
  }

  function autoSellLabelNearCenter(label) {
    return autoSellLabelDistance(label) < 260;
  }

  function autoSellDialogTitle(dialog) {
    const text = ((dialog && dialog.textContent) || '').replace(/\s+/g, ' ').trim();
    return text.slice(0, 30) || '未知視窗';
  }

  async function autoSellCloseDialog(dialog) {
    // 開錯視窗時關閉它：先找關閉按鈕，找不到派發 Escape
    const closeBtn = autoSellFindByText(dialog, /^(關閉|離開|取消|✕|×|X)$/) ||
      dialog.querySelector('[class*="close"], [id*="close"]');
    if (closeBtn && autoSellVisible(closeBtn)) {
      closeBtn.click();
    } else {
      for (const type of ['keydown', 'keyup']) {
        const ev = new KeyboardEvent(type, { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true });
        document.body.dispatchEvent(ev);
        document.dispatchEvent(new KeyboardEvent(type, { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent(type, { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true, cancelable: true }));
      }
    }
    await autoSellSleep(900);
    return !autoSellVisible(dialog);
  }

  function autoSellIsSellDialog(dialog) {
    if (!dialog) return false;
    const text = dialog.textContent || '';
    return /已選\s*\d+\s*個/.test(text) || (/販賣/.test(text) && /購買/.test(text));
  }

  // 回傳 { dialog } 成功；{ dialog: null, reason } 明確失敗（逾時/開錯視窗重試用完/中止）
  async function autoSellWalkToNpc(npcName, myGen) {
    const aborted = () => autoSellAbort || (window.__autoSellRunGen || 0) !== myGen;
    const startedAt = Date.now();
    let deadline = startedAt + 60000;
    let lastClickAt = 0;
    let spaceTries = 0;
    let wrongWindowRetries = 0; // 開錯視窗重試次數（至少重試 2 次才失敗）
    while (Date.now() < deadline && !aborted()) {
      const dialog = autoSellFindDialog();
      if (autoSellIsSellDialog(dialog)) return { dialog: dialog };
      if (dialog) {
        // 開錯視窗（無販賣分頁）：關閉、移動到目標 NPC 重試，不直接失敗
        const title = autoSellDialogTitle(dialog);
        if (wrongWindowRetries >= 2) {
          return { dialog: null, reason: '開錯視窗「' + title + '」且重試 2 次仍找不到販賣分頁' };
        }
        wrongWindowRetries++;
        autoSellStatus('開錯視窗「' + title + '」（無販賣分頁），關閉後移動到' + npcName + '重試（第 ' + wrongWindowRetries + '/2 次）...');
        await autoSellCloseDialog(dialog);
        spaceTries = 0;
        lastClickAt = 0; // 強制立即尋路移動
        deadline = Math.max(deadline, Date.now() + 30000); // 重試給足移動時間
        const labelAfterClose = autoSellNpcLabel(npcName);
        if (labelAfterClose) { clickOnNpc(labelAfterClose); lastClickAt = Date.now(); }
        await autoSellSleep(1200);
        continue;
      }
      const prompt = autoSellFindPrompt(npcName); // 精確匹配所選 NPC 提示
      const label = autoSellNpcLabel(npcName);
      const labelDist = autoSellLabelDistance(label);
      const labelNear = labelDist < 260;
      if (prompt && labelNear) {
        // 精確提示 + 目標標籤在附近，兩者都核對通過才按空白鍵互動
        autoSellStatus('已在' + npcName + '旁（標籤距離 ' + Math.round(labelDist) + 'px），開啟介面中...（第 ' + (spaceTries + 1) + ' 次互動）');
        autoSellPressSpace();
        spaceTries++;
        await autoSellSleep(1200);
        const d2 = autoSellFindDialog();
        if (autoSellIsSellDialog(d2)) return { dialog: d2 };
        if (d2) continue; // 開錯視窗：下一輪走關閉+重試
        if (spaceTries >= 3 && label && Date.now() - lastClickAt > 3600) {
          clickOnNpc(label); // 空白鍵三次無效，改點目標 NPC 本體一次
          lastClickAt = Date.now();
          spaceTries = 0;
        }
        continue;
      }
      // 不在目標 NPC 旁（提示是別的 NPC、或目標標籤不在附近）：不按空白鍵，尋路移動
      if (label) {
        const anyPrompt = autoSellFindAnyPrompt();
        const where = anyPrompt && !prompt
          ? '目前在其他 NPC 旁（提示「' + anyPrompt + '」），非' + npcName + '，'
          : (prompt && !labelNear ? '提示符合但' + npcName + '標籤不在附近（距離 ' + Math.round(labelDist) + 'px），' : '');
        autoSellStatus(where + '前往' + npcName + '...（已等待 ' + Math.round((Date.now() - startedAt) / 1000) + ' 秒）');
        if (Date.now() - lastClickAt > 3600) { // 不要每輪重點，以免打斷尋路
          clickOnNpc(label); // 沿用 helper 原生 A* 點擊尋路
          lastClickAt = Date.now();
        }
      } else {
        autoSellStatus('找不到 NPC 標籤「' + npcName + '」，等待中...（已等待 ' + Math.round((Date.now() - startedAt) / 1000) + ' 秒）');
      }
      await autoSellSleep(1200);
    }
    if (aborted()) return { dialog: null, reason: '使用者停止' };
    return { dialog: null, reason: '前往/開啟' + npcName + '介面逾時' + (wrongWindowRetries ? '（含開錯視窗重試 ' + wrongWindowRetries + ' 次）' : '') };
  }
  function autoSellCellMarked(cell) {
    const text = (cell.textContent || '');
    if (text.includes('✓') || text.includes('✔')) return true;
    const cls = (cell.className && cell.className.toString()) || '';
    if (/selected|marked|checked|active/i.test(cls)) return true;
    return !!cell.querySelector('[class*="check"], [class*="selected"], [class*="mark"]');
  }

  function autoSellFindScroller(dialog) {
    let best = null;
    for (const el of dialog.querySelectorAll('div')) {
      if (!autoSellVisible(el)) continue;
      if (el.scrollHeight > el.clientHeight + 40 && el.clientHeight > 80) {
        if (!best || el.scrollHeight > best.scrollHeight) best = el;
      }
    }
    return best;
  }

  function autoSellDiagText(diag) {
    if (!diag) return '';
    const parts = ['檢查 ' + diag.checked, '卡片 ' + diag.card, 'Tier不明 ' + diag.tierUnknown,
      'Tier>=門檻 ' + diag.tierTooHigh, '部位不明 ' + (diag.slotUnknown || 0), '品質不明 ' + diag.qualityUnknown, '品質未勾 ' + diag.qualityFiltered,
      '已裝備 ' + diag.equipped, '上鎖 ' + diag.locked, '價格0 ' + diag.priceZero,
      '保護精煉 ' + diag.protectRefined, '保護插卡 ' + diag.protectCarded,
      '已標記 ' + diag.alreadyMarked, '標記未驗證 ' + diag.markUnverified,
      '批量選取 ' + (diag.batchSelected || 0), '取消標記 ' + (diag.batchUnmarked || 0),
      '未選取 ' + (diag.notSelected || 0), '不明保留 ' + (diag.unknownKept || 0)];
    return '診斷：' + parts.join('／');
  }

  function autoSellShowList(marked, selected, diag) {
    const el = document.getElementById('ro-autosell-list');
    if (!el) return;
    const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const line = i => esc(i.name) + ' T' + (i.tier === null ? '?' : i.tier) + ' ' + esc(i.quality || '品質不明') + ' ' + (i.price === null ? '?' : i.price) + '點';
    const head = marked.slice(0, 20).map(line).join('<br>');
    const rest = marked.slice(20).map(line).join('<br>');
    el.innerHTML = (diag ? '<div style="color:#fbbf24;">' + esc(autoSellDiagText(diag)) + '</div>' : '') +
      '<div style="color:#cbd5e1;">清單共 ' + marked.length + ' 件' +
      (selected ? '（介面已選 ' + selected.count + ' 個 · ' + (selected.total || 0).toLocaleString() + ' 點）' : '') + '</div>' +
      (head ? '<div>' + head + '</div>' : '') +
      (rest ? '<details><summary style="cursor:pointer;color:#38bdf8;">展開其餘 ' + (marked.length - 20) + ' 件</summary><div>' + rest + '</div></details>' : '');
  }

  // v9 批量選取：用介面「按品質選取」瞬間選完該分類，再逐件取消標記例外。
  // 安全紅線：只點「選取」類按鈕，絕不點「一鍵販賣/販賣/出售」——那會直接賣掉，
  // 批量品質選取可能含 T8 以上/受保護裝備，必須先取消標記例外才能賣。
  function autoSellOptionChecked(el) {
    if (!el) return null;
    const input = el.tagName === 'INPUT' ? el : (el.querySelector && el.querySelector('input[type="checkbox"]'));
    if (input) return !!input.checked;
    const aria = el.getAttribute && el.getAttribute('aria-checked');
    if (aria !== null && aria !== undefined) return aria === 'true';
    const cls = (el.className && el.className.toString()) || '';
    if (/checked|selected|active/i.test(cls)) return true;
    const t = el.textContent || '';
    if (t.includes('☑') || t.includes('✓')) return true;
    if (t.includes('☐')) return false;
    return null;
  }

  function autoSellFindOption(root, regex) {
    if (!root) return null;
    let best = null;
    for (const el of root.querySelectorAll('label, [role="checkbox"]')) {
      if (!autoSellVisible(el)) continue;
      if (el.closest && el.closest('#ro-autosell-section')) continue; // 不碰自家面板
      const text = (el.textContent || '').trim();
      if (text.length > 30) continue;
      if (regex.test(text) && (!best || text.length < (best.textContent || '').trim().length)) best = el;
    }
    if (best) return best;
    for (const input of root.querySelectorAll('input[type="checkbox"]')) {
      if (!autoSellVisible(input)) continue;
      if (input.closest && input.closest('#ro-autosell-section')) continue;
      const wrap = input.closest('label, div, span');
      const text = wrap ? (wrap.textContent || '').trim() : '';
      if (text.length <= 30 && regex.test(text)) return wrap || input;
    }
    return null;
  }

  async function autoSellSetOption(el, want) {
    if (!el) return false;
    if (autoSellOptionChecked(el) === want) return true;
    const input = el.tagName === 'INPUT' ? el : (el.querySelector && el.querySelector('input[type="checkbox"]'));
    (input || el).click();
    await autoSellSleep(80);
    return autoSellOptionChecked(el) === want;
  }

  function autoSellFindBatchSelectButton(root) {
    if (!root) return null;
    let best = null;
    for (const el of root.querySelectorAll('button, div, span, a, li')) {
      if (!autoSellVisible(el)) continue;
      if (el.closest && el.closest('#ro-autosell-section')) continue;
      const text = (el.textContent || '').trim();
      if (text.length > 20) continue;
      if (/販賣|出售|賣出/.test(text)) continue; // 直接賣的按鈕絕不點
      if (/^(按品質選取|依品質選取|品質選取|批量選取|一鍵選取|全選)$/.test(text) ||
          /(按品質|依品質|批量|一鍵)選取/.test(text)) {
        if (!best || text.length < (best.textContent || '').trim().length) best = el;
      }
    }
    return best;
  }

  // 依面板 config 設定批量選項：品質勾選讀 qualities、包含已插卡/已精煉與保護開關相反。
  // 回傳找到的品質選項數（0 = 找不到批量選項）。
  async function autoSellApplyBatchOptions(root, qualities) {
    let foundQuality = 0;
    for (const q of AUTOSELL_QUALITIES) {
      const opt = autoSellFindOption(root, new RegExp(q));
      if (opt) {
        foundQuality++;
        await autoSellSetOption(opt, qualities[q] !== false);
      }
    }
    const cardedOpt = autoSellFindOption(root, /包含已插卡|已插卡/);
    if (cardedOpt) await autoSellSetOption(cardedOpt, !config.autoSellProtectCarded);
    const refinedOpt = autoSellFindOption(root, /包含已精煉|已精煉|升星/);
    if (refinedOpt) await autoSellSetOption(refinedOpt, !config.autoSellProtectRefined);
    return foundQuality;
  }

  // 嘗試批量選取目前分類。回傳 { ok:true } 或 { ok:false, reason }（呼叫端退回逐件標記）。
  async function autoSellTryBatchSelect(dialog, qualities) {
    let foundQuality = await autoSellApplyBatchOptions(dialog, qualities);
    let btn = autoSellFindBatchSelectButton(dialog);
    if (!btn && foundQuality === 0) {
      // 批量選項可能藏在彈窗裡：找「按品質/批量」入口點開（不含販賣字樣的才點）
      let opener = null;
      for (const el of dialog.querySelectorAll('button, div, span, a, li')) {
        if (!autoSellVisible(el)) continue;
        const text = (el.textContent || '').trim();
        if (text.length > 20 || /販賣|出售|賣出/.test(text)) continue;
        if (/按品質|批量/.test(text) && (!opener || text.length < (opener.textContent || '').trim().length)) opener = el;
      }
      if (opener) {
        opener.click();
        await autoSellSleep(300);
        foundQuality = await autoSellApplyBatchOptions(document.body, qualities);
        btn = autoSellFindBatchSelectButton(document.body) ||
          autoSellFindByText(document.body, /^(選取|確認|確定|套用)$/);
      }
    }
    if (foundQuality === 0) return { ok: false, reason: '找不到批量品質選項' };
    if (!btn) return { ok: false, reason: '找不到批量選取按鈕（不點一鍵販賣）' };
    btn.click();
    await autoSellSleep(300);
    return { ok: true };
  }

  function runAutoSell() {
    const gen = window.__autoSellRunGen || 0;
    if (autoSellPromise && autoSellPromiseGen === gen) return autoSellPromise; // 同世代已在執行：等同一流程結果
    if (autoSellPromise) {
      // 上一世代（停止前）流程還在收尾：等它結束後以新世代重新執行，不拿舊結果假完成
      return autoSellPromise.catch(() => {}).then(() => runAutoSell());
    }
    autoSellPromiseGen = gen;
    autoSellPromise = runAutoSellInternal().finally(() => { autoSellPromise = null; });
    return autoSellPromise;
  }

  async function runAutoSellInternal() {
    if (!config.autoSellEnabled) { autoSellStatus('失敗：未啟用（請先勾選啟用）'); return { ok: false, reason: '未啟用' }; }
    const state = detectGameState();
    if (state === 'IN_COMBAT' || state === 'CARD_PICKER') {
      autoSellStatus('失敗：戰鬥中不執行賣裝備');
      return { ok: false, reason: '戰鬥中' };
    }
    const myGen = window.__autoSellRunGen || 0;
    const aborted = () => autoSellAbort || (window.__autoSellRunGen || 0) !== myGen;
    autoSellRunning = true;
    autoSellAbort = false;
    const wasEnabled = !!config.enabled;
    if (wasEnabled) {
      config.enabled = false; // 與自動刷關互斥：賣裝備期間暫停刷關，結束後恢復
      autoSellStatus('暫停自動刷關，開始賣裝備流程');
    }
    const maxTier = parseInt(config.autoSellMaxTierExclusive, 10) || 8;
    const qualities = config.autoSellQualities || {};
    const marked = [];
    let expectedTotal = 0;
    let expectedTotalUnknown = false; // 有保留件價格不明時不以總價核對（只核對件數）
    // v6 診斷統計：檢查總數與跳過原因分布，Dry-run 完成顯示在清單區
    const diag = { checked: 0, card: 0, slotUnknown: 0, tierUnknown: 0, tierTooHigh: 0, qualityUnknown: 0,
      qualityFiltered: 0, equipped: 0, locked: 0, priceZero: 0,
      protectRefined: 0, protectCarded: 0, alreadyMarked: 0, markUnverified: 0,
      batchSelected: 0, batchUnmarked: 0, notSelected: 0, unknownKept: 0 };
    try {
      let dialog = autoSellFindDialog();
      if (!autoSellIsSellDialog(dialog)) {
        if (detectGameState() !== 'LOBBY' && detectGameState() !== 'NPC_DIALOG') {
          autoSellStatus('失敗：不在大廳（目前狀態 ' + detectGameState() + '）');
          return { ok: false, reason: '不在大廳（' + detectGameState() + '）' };
        }
        autoSellStatus('前往' + (config.autoSellNpc || '礦石商人') + '...');
        const walkResult = await autoSellWalkToNpc(config.autoSellNpc || '礦石商人', myGen);
        dialog = walkResult.dialog;
        if (!dialog) {
          const reason = walkResult.reason || '開啟商人介面失敗';
          autoSellStatus('失敗：' + reason + '，已中止');
          return { ok: false, reason: reason };
        }
      }
      if (aborted()) { autoSellStatus('失敗：使用者停止，已中止'); return { ok: false, reason: '使用者停止' }; }
      // 切到販賣分頁，確認販賣介面存在才標記
      autoSellStatus('開啟介面中：切換販賣分頁...');
      if (!autoSellParseSelected(dialog)) {
        const sellTab = autoSellFindByText(dialog, /^販賣$/);
        if (sellTab) { sellTab.click(); await autoSellSleep(300); }
      }
      dialog = autoSellFindDialog() || dialog;
      if (!autoSellParseSelected(dialog) && !autoSellFindByText(dialog, /^販賣$/)) {
        autoSellStatus('失敗：介面已開啟但找不到販賣分頁，已中止');
        return { ok: false, reason: '找不到販賣分頁' };
      }
      // 先清除既有選取，避免誤賣先前手動標記
      const clearBtn = autoSellFindByText(dialog, /^清除選取$/);
      if (clearBtn) { clearBtn.click(); await autoSellSleep(150); }

      // v7 雙重保險之一：只遍歷裝備分類分頁，絕不進「全部」與「卡片」分類。
      // .6 在「全部」遍歷靠 tooltip 判卡片，卡片 tooltip 提及部位字眼使判定失效而誤選卡片。
      // 裝備分類間物品不重疊；元素身分（WeakMap+格子簽名）去重防虛擬列表重複處理，
      // 不用名稱簽名去重，避免誤殺同名同價的多件裝備。
      const AUTOSELL_EQUIP_CATEGORIES = ['武器', '頭部', '護甲', '盾牌', '披肩', '鞋子', '飾品'];
      const seen = new WeakMap(); // element -> 上次處理的格子文字簽名（虛擬列表元素重用時簽名改變會重新處理）
      // v9 批量優先：每分類先用介面批量按品質選取，再逐件檢查已選格子取消標記例外；
      // 找不到批量 UI（或批量選不到任何裝備）的分類退回 v8 逐件 hover 標記，狀態會註明。
      const cellSig = cell => (cell.textContent || '').trim().replace(/[✓✔]/g, '');
      // 例外判定完全依面板 config，不寫死：Tier 門檻、勾選品質、保護已精煉/升星開關、
      // 保護已插卡開關；卡片、價格 0、已裝備、上鎖永遠排除。回傳 diag 原因 key 或 ''。
      // v10 只取消「確定不符合」者（正面證據）：.9 把 Tier/品質/部位解析不明全當例外，
      // 批量選取後大量取消勾選、符合條件裝備也被取消。批量路徑（keepUnknown=true）
      // 在裝備分類內選到的解析不明件保留選取，診斷計「不明保留」；五品質全勾時
      // 品質不明更不該排除。逐件標記路徑（keepUnknown=false）維持保守：不明不標記。
      const exceptionReason = (info, keepUnknown) => {
        if (info.isCard) return 'card';                                   // 名稱含卡片，永遠不賣
        if (info.tier !== null && info.tier >= maxTier) return 'tierTooHigh'; // Tier 明確 >= 門檻
        if (info.quality && qualities[info.quality] === false) return 'qualityFiltered'; // 品質明確且未勾選
        if (info.equipped) return 'equipped';                              // 已裝備永遠不賣
        if (info.locked) return 'locked';                                  // 上鎖永遠不賣
        if (info.price !== null && info.price <= 0) return 'priceZero';    // 價格明確 0 永遠不賣
        if (config.autoSellProtectRefined && info.refined) return 'protectRefined'; // +N/★N>0
        if (config.autoSellProtectCarded && info.carded) return 'protectCarded';    // tooltip 明示已插卡
        if (!keepUnknown) {
          if (!info.slot) return 'slotUnknown';
          if (info.tier === null) return 'tierUnknown';
          if (!info.quality) return 'qualityUnknown';
          if (info.price === null) return 'priceZero';
        }
        return '';
      };
      // 捲動遍歷目前分類所有格子（虛擬列表），handleCell 逐格處理；元素身分+簽名去重
      const scrollPass = async (category, scroller, handleCell) => {
        let pass = 0;
        while (!aborted() && pass < 60) {
          pass++;
          dialog = autoSellFindDialog() || dialog;
          const cells = autoSellFindCells(dialog);
          let newInPass = 0;
          for (const cell of cells) {
            if (aborted()) break;
            const sig = cellSig(cell);
            if (seen.get(cell) === sig) continue;
            seen.set(cell, sig);
            newInPass++;
            await handleCell(cell);
            seen.set(cell, cellSig(cell)); // 標記/取消標記後簽名改變，更新避免重複處理
          }
          autoSellStatus('標記中（' + category + '分類第 ' + pass + ' 輪）：已驗證標記 ' + marked.length + ' 件...');
          if (!scroller) break;
          const prevTop = scroller.scrollTop;
          scroller.scrollTop = Math.min(scroller.scrollHeight, prevTop + Math.max(240, scroller.clientHeight * 0.95));
          await autoSellSleep(180);
          if (scroller.scrollTop === prevTop && newInPass === 0) break;
          if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4 && newInPass === 0) break;
        }
      };
      // 退回路徑：v8 逐件 hover 標記（找不到批量 UI 時用）
      const handleCellPerItem = async cell => {
        const preReason = autoSellCellPrefilter(cell, qualities);
        if (preReason) { diag.checked++; diag[preReason]++; return; }
        const tooltip = await autoSellHoverAndRead(cell);
        const info = autoSellParseItem(cell, tooltip);
        diag.checked++;
        const reason = exceptionReason(info, false);
        if (reason) { diag[reason]++; return; }
        if (autoSellCellMarked(cell)) { diag.alreadyMarked++; return; } // 已標記不重複點（避免取消）
        const before = autoSellParseSelected(autoSellFindDialog() || dialog);
        cell.click();
        await autoSellSleep(90);
        let after = autoSellParseSelected(autoSellFindDialog() || dialog);
        let countUp = !!(before && after && after.count === before.count + 1);
        if (!countUp && !autoSellCellMarked(cell)) {
          await autoSellSleep(160);
          after = autoSellParseSelected(autoSellFindDialog() || dialog);
          countUp = !!(before && after && after.count === before.count + 1);
        }
        if (countUp || autoSellCellMarked(cell)) {
          marked.push(info);
          expectedTotal += info.price;
          if (marked.length % 10 === 0) autoSellStatus('標記中：已驗證標記 ' + marked.length + ' 件，預估 ' + expectedTotal.toLocaleString() + ' 點...');
        } else {
          diag.markUnverified++;
          console.warn('[AutoSell] 標記未成功，不計入：', info.name);
        }
      };
      // 批量路徑：已選格子逐件快速檢查，不符合 config 者點擊取消標記；未選到的不 hover 分類原因
      const handleCellBatch = async cell => {
        diag.checked++;
        if (!autoSellCellMarked(cell)) {
          const preReason = autoSellCellPrefilter(cell, qualities);
          if (preReason && preReason !== 'alreadyMarked') diag[preReason]++;
          else diag.notSelected++;
          return;
        }
        diag.batchSelected++;
        const tooltip = await autoSellHoverAndRead(cell);
        const info = autoSellParseItem(cell, tooltip);
        const reason = exceptionReason(info, true); // 只取消確定不符合，不明保留
        if (!reason) {
          if (!info.slot || info.tier === null || !info.quality || info.price === null) diag.unknownKept++;
          marked.push(info);
          if (info.price === null) expectedTotalUnknown = true;
          else expectedTotal += info.price;
          return;
        }
        const before = autoSellParseSelected(autoSellFindDialog() || dialog);
        cell.click(); // 取消標記例外
        await autoSellSleep(90);
        let after = autoSellParseSelected(autoSellFindDialog() || dialog);
        let countDown = !!(before && after && after.count === before.count - 1);
        if (!countDown && autoSellCellMarked(cell)) {
          await autoSellSleep(160);
          after = autoSellParseSelected(autoSellFindDialog() || dialog);
          countDown = !!(before && after && after.count === before.count - 1);
        }
        if (countDown || !autoSellCellMarked(cell)) {
          diag[reason]++;
          diag.batchUnmarked++;
        } else {
          diag.markUnverified++; // 取消失敗：marked 未計入但介面仍選著，最終核對不一致會中止販賣
          console.warn('[AutoSell] 取消標記未成功（將因不一致中止販賣）：', info.name, reason);
        }
      };
      autoSellStatus('標記中：批量選取優先（找不到批量 UI 的分類退回逐件）...');
      for (const category of AUTOSELL_EQUIP_CATEGORIES) {
        if (aborted()) break;
        dialog = autoSellFindDialog() || dialog;
        const catBtn = autoSellFindByText(dialog, new RegExp('^' + category + '\\s*\\d*$'));
        if (!catBtn) {
          console.warn('[AutoSell] 找不到裝備分類分頁「' + category + '」，跳過（不退回全部/卡片分類）');
          continue;
        }
        catBtn.click();
        await autoSellSleep(250);
        dialog = autoSellFindDialog() || dialog;
        const scroller = autoSellFindScroller(dialog);
        if (scroller && scroller.scrollTop !== 0) { scroller.scrollTop = 0; await autoSellSleep(120); }
        const beforeBatch = autoSellParseSelected(dialog);
        const batch = await autoSellTryBatchSelect(dialog, qualities);
        dialog = autoSellFindDialog() || dialog;
        if (batch.ok) {
          const afterBatch = autoSellParseSelected(dialog);
          const anyMarked = autoSellFindCells(dialog).some(c => autoSellCellMarked(c));
          if ((beforeBatch && afterBatch && afterBatch.count > beforeBatch.count) || anyMarked) {
            autoSellStatus('批量選取完成（' + category + '），檢查例外取消標記中...');
            await scrollPass(category, scroller, handleCellBatch);
            continue;
          }
          autoSellStatus('批量選取無效（' + category + ' 未選到任何裝備），退回逐件標記...');
        } else {
          autoSellStatus('找不到批量 UI（' + category + '：' + batch.reason + '），退回逐件標記...');
        }
        await scrollPass(category, scroller, handleCellPerItem);
      }

      if (aborted()) { autoSellStatus('失敗：使用者停止，已中止標記'); return { ok: false, reason: '使用者停止' }; }
      dialog = autoSellFindDialog() || dialog;
      const selected = autoSellParseSelected(dialog);
      const mismatch = !selected || selected.count !== marked.length ||
        (!expectedTotalUnknown && selected.total !== null && selected.total !== expectedTotal);
      const summary = '標記 ' + marked.length + ' 件，預估 ' + expectedTotal.toLocaleString() + ' 點' +
        (selected ? '（介面已選 ' + selected.count + ' 個 · ' + (selected.total || 0).toLocaleString() + ' 點）' : '（介面未顯示已選資訊）') +
        (mismatch ? ' ⚠️ 與介面不一致' : ' ✓ 與介面一致');
      console.log('[AutoSell] 清單：', marked.map(i => i.name + ' T' + i.tier + ' ' + i.quality + ' ' + i.price).join('；'));
      console.log('[AutoSell] ' + autoSellDiagText(diag));
      autoSellShowList(marked, selected, diag);

      if (config.autoSellDryRun) {
        autoSellStatus('Dry-run 完成：' + summary + '，未販賣，已清除選取');
        const clearBtn2 = autoSellFindByText(dialog, /^清除選取$/);
        if (clearBtn2) clearBtn2.click();
        return { ok: true, summary: summary, marked: marked.length, total: expectedTotal };
      }
      if (mismatch) {
        autoSellStatus('警告：與介面已選不一致，中止販賣並清除選取：' + summary);
        const clearBtn3 = autoSellFindByText(dialog, /^清除選取$/);
        if (clearBtn3) clearBtn3.click();
        return { ok: false, reason: '與介面已選不一致：' + summary };
      }
      if (marked.length === 0) { autoSellStatus('完成：沒有符合條件的裝備'); return { ok: true, summary: '標記 0 件', marked: 0, total: 0 }; }
      const sellBtn = autoSellFindByText(dialog, /^販賣$/);
      if (!sellBtn) { autoSellStatus('失敗：找不到販賣按鈕，已中止'); return { ok: false, reason: '找不到販賣按鈕' }; }
      sellBtn.click();
      await autoSellSleep(900);
      // 處理可能的確認對話框（未驗證，有才點）
      const confirmBtn = autoSellFindByText(document.body, /^(確認|確定|販賣|出售|賣出)$/);
      if (confirmBtn && confirmBtn !== sellBtn) {
        confirmBtn.click();
        await autoSellSleep(900);
      }
      autoSellStatus('販賣完成：' + summary);
      return { ok: true, summary: summary, marked: marked.length, total: expectedTotal };
    } catch (e) {
      console.warn('[AutoSell] 執行例外', e);
      autoSellStatus('失敗：執行例外：' + (e && e.message ? e.message : e));
      return { ok: false, reason: '執行例外：' + (e && e.message ? e.message : e) };
    } finally {
      autoSellRunning = false;
      if (wasEnabled && !window.__autoSellUserStopped && !aborted()) {
        config.enabled = true; // 只恢復刷關，不覆寫完成/失敗狀態
      }
    }
  }

  function autoSellBuildPanelSection() {
    const body = document.getElementById('ro-helper-body');
    if (!body || document.getElementById('ro-autosell-section')) return;
    const section = document.createElement('div');
    section.id = 'ro-autosell-section';
    section.style.cssText = 'margin-top:8px;padding-top:8px;border-top:1px dashed rgba(255,255,255,0.12);font-size:11px;color:#cbd5e1;display:flex;flex-direction:column;gap:6px;';
    const q = config.autoSellQualities || {};
    section.innerHTML =
      '<div style="font-weight:700;color:#38bdf8;">🛒 自動賣裝備 (AutoSell 改版)</div>' +
      '<label style="display:flex;justify-content:space-between;align-items:center;">啟用 <input type="checkbox" id="ro-autosell-enabled"></label>' +
      '<label style="display:flex;justify-content:space-between;align-items:center;">NPC <select id="ro-autosell-npc" class="ro-h-select" style="width:130px;font-size:11px;">' +
      '<option value="礦石商人">礦石商人</option><option value="裝備商人">裝備商人</option></select></label>' +
      '<label style="display:flex;justify-content:space-between;align-items:center;">賣 Tier &lt; <input type="number" id="ro-autosell-tier" class="ro-h-input" min="2" max="12" step="1" style="width:55px;text-align:center;"></label>' +
      '<div id="ro-autosell-qualities" style="display:flex;gap:6px;flex-wrap:wrap;">' +
      AUTOSELL_QUALITIES.map(name => '<label><input type="checkbox" data-quality="' + name + '"> ' + name + '</label>').join('') +
      '</div>' +
      '<label style="display:flex;justify-content:space-between;align-items:center;">保護已精煉/升星 <input type="checkbox" id="ro-autosell-protect-refined"></label>' +
      '<label style="display:flex;justify-content:space-between;align-items:center;">保護已插卡 <input type="checkbox" id="ro-autosell-protect-carded"></label>' +
      '<label style="display:flex;justify-content:space-between;align-items:center;">Dry-run（只標記不賣） <input type="checkbox" id="ro-autosell-dryrun"></label>' +
      '<label style="display:flex;justify-content:space-between;align-items:center;">觸發 <select id="ro-autosell-trigger" class="ro-h-select" style="width:150px;font-size:11px;">' +
      '<option value="manual">手動按鈕</option><option value="auto">每場結算回城自動</option></select></label>' +
      '<button type="button" id="ro-autosell-run" class="ro-h-btn-secondary" style="padding:6px;font-size:11.5px;font-weight:700;">🛒 立即執行賣裝備</button>' +
      '<div id="ro-autosell-status" style="color:#94a3b8;line-height:1.4;">待命</div>' +
      '<div id="ro-autosell-list" style="color:#94a3b8;line-height:1.5;max-height:220px;overflow-y:auto;"></div>';
    body.appendChild(section);

    const bind = (id, key, isCheckbox) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (isCheckbox) el.checked = !!config[key]; else el.value = config[key];
      el.addEventListener('change', () => {
        config[key] = isCheckbox ? el.checked : (el.type === 'number' ? parseInt(el.value, 10) : el.value);
        saveConfig();
      });
    };
    bind('ro-autosell-enabled', 'autoSellEnabled', true);
    bind('ro-autosell-npc', 'autoSellNpc', false);
    bind('ro-autosell-tier', 'autoSellMaxTierExclusive', false);
    bind('ro-autosell-protect-refined', 'autoSellProtectRefined', true);
    bind('ro-autosell-protect-carded', 'autoSellProtectCarded', true);
    bind('ro-autosell-dryrun', 'autoSellDryRun', true);
    bind('ro-autosell-trigger', 'autoSellTrigger', false);
    section.querySelectorAll('#ro-autosell-qualities input[data-quality]').forEach(cb => {
      cb.checked = q[cb.dataset.quality] !== false;
      cb.addEventListener('change', () => {
        if (!config.autoSellQualities) config.autoSellQualities = {};
        config.autoSellQualities[cb.dataset.quality] = cb.checked;
        saveConfig();
      });
    });
    const runBtn = document.getElementById('ro-autosell-run');
    if (runBtn) runBtn.addEventListener('click', () => { runAutoSell(); });
  }

  // 面板可能被重建，定期補掛 AutoSell 區塊；同時監看結算→回城自動觸發
  setInterval(() => {
    try {
      autoSellBuildPanelSection();
      const state = detectGameState();
      if (state === 'GAME_OVER') autoSellArmedForSettlement = true;
      if (state === 'IN_COMBAT') autoSellArmedForSettlement = false;
      if (config.autoSellEnabled && config.autoSellTrigger === 'auto' &&
          autoSellArmedForSettlement && autoSellPrevState === 'GAME_OVER' &&
          (state === 'LOBBY' || state === 'NPC_DIALOG') && !autoSellRunning) {
        autoSellArmedForSettlement = false;
        setTimeout(() => { runAutoSell(); }, 3000);
      }
      autoSellPrevState = state;
    } catch (e) {}
  }, 1500);

  // ==========================================
  // 10. 暴露主控台工具 (Console Tools)
  // ==========================================
  window.RO_CONTROLLER = window.RO_HELPER = {
    clearPartyState: clearPartyState,
    testPick: manualTestPick,
    selectCard: selectBestCardIndex,
    getRarity: getCardRarity,
    resume: handlePause,
    pickLobby: handleLobbyPicker,
    findFocus: findFocusButton,
    findBanish: findBanishButton,
    getState: detectGameState,
    autoSell: runAutoSell, // [AutoSell 改版新增]
    openSkills: openSkillsModal,
    openItems: openItemsModal,
    items: RUN_ITEMS_DATABASE,
    selectStage: (stageId) => {
      const target = STAGES_CONFIG.find(s => s.id === stageId);
      if (!target) {
        console.warn(`[RO Controller] 未知關卡 ID: ${stageId}，可用 ID:`, STAGES_CONFIG.map(s => s.id));
        return false;
      }
      config.targetStage = stageId;
      config.autoFestival = (stageId === 'louyang');
      saveConfig();
      const stageSel = document.getElementById('ro-h-stage');
      if (stageSel) stageSel.value = stageId;
      const festCb = document.getElementById('ro-h-festival');
      if (festCb) festCb.checked = config.autoFestival;
      console.log(`[RO Controller] 已切換目標關卡為: ${target.name}`);
      return true;
    },
    show: () => {
      config.minimized = false;
      createFloatingPanel();
      openSkillsModal();
    },
    openHistory: openHistoryModal,
    resetSolo: resetToSolo,
    getHistory: () => pickHistory,
    clearHistory: clearPickHistory,
    config: config,
    jobs: JOB_DATABASE,
    stages: STAGES_CONFIG,
    save: saveConfig
  };

  // ==========================================
  // 11. 啟動程序 (Bootstrap)
  // ==========================================
  function init() {
    console.log(`%c[RO Controller v${SCRIPT_VERSION}] 控制中心載入成功 (預設待命未啟動)！`, 'color: #10b981; font-weight: bold;');

    const startControllerUI = () => {
      createFloatingPanel();
      // 首次載入或未確認過技能時，自動彈出技能專注與放逐設定視窗供玩家即時勾選
      if (!config.skillsConfigured) {
        setTimeout(openSkillsModal, 500);
      }
    };

    if (document.body) {
      startControllerUI();
    } else {
      window.addEventListener('DOMContentLoaded', startControllerUI);
    }

    setInterval(mainLoop, 320);
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const modal = document.getElementById('ro-helper-skills-modal');
      if (modal && modal.style.display !== 'none') {
        closeSkillsModal();
      }
      const itemsModal = document.getElementById('ro-helper-items-modal');
      if (itemsModal && itemsModal.style.display !== 'none') {
        closeItemsModal();
      }
      const diffModal = document.getElementById('ro-helper-difficulty-modal');
      if (diffModal && diffModal.style.display !== 'none') {
        closeDifficultyModal();
      }
      const histModal = document.getElementById('ro-helper-history-modal');
      if (histModal && histModal.style.display !== 'none') {
        closeHistoryModal();
      }
    }
  });

  init();

})();
